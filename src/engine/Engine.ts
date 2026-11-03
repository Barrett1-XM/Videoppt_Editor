import * as THREE from 'three';
import type { Slide, Theme } from '../core/model/types';
import type { FramePlan } from '../core/timeline/plan';
import { SlideView, type MediaOptions } from './SlideView';
import { TransitionCompositor } from './transitions/compositor';
import { noChrome, type ChromeLookup } from '../core/footer';
import { lerpBox, type MorphBox } from '../core/morph/morph';
import { easeInOutCubic } from './kit/easing';

/**
 * 渲染引擎。一个 Engine 绑定一个 canvas。
 * 预览、缩略图、放映、导出各用一个实例，但调用的是同一套效果代码。
 *
 * 内部有两个 SlideView：主视图（当前页）和副视图（转场时的上一页）。
 * 只画一页时只用主视图；转场时两页各画到离屏贴图，再由 TransitionCompositor 合成到屏幕。
 */
export class Engine {
  readonly renderer: THREE.WebGLRenderer;
  private views: [SlideView, SlideView];
  private compositor = new TransitionCompositor();
  private aspect = 16 / 9;

  /**
   * media：视频元素怎么播（见 engine/objects/media.ts）。编辑画布、放映用 live，导出视频用 frames，
   * 缩略图、PDF 这些静态画面用缺省的 poster（只画封面）。只有放映的观众画面让视频出声（audio）。
   */
  constructor(
    readonly canvas: HTMLCanvasElement, width: number, height: number,
    opts: { preserveDrawingBuffer?: boolean; media?: MediaOptions } = {},
  ) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: opts.preserveDrawingBuffer });
    this.renderer.setPixelRatio(1);
    this.views = [new SlideView(this.renderer, width, height, opts.media), new SlideView(this.renderer, width, height, opts.media)];
    this.setSize(width, height);
  }

  setSize(w: number, h: number) {
    this.renderer.setSize(w, h, false);
    this.aspect = w / h;
    for (const v of this.views) v.setSize(w, h);
  }

  /** 主视图（当前页）。编辑器的选择框、点选、拖动都查询它 */
  get view(): SlideView {
    return this.views[0];
  }

  get ready() {
    return this.view.ready;
  }

  /** 把一页加载到主视图（只画一页的场合：缩略图、简单预览） */
  load(slide: Slide, theme: Theme) {
    return this.view.load(slide, theme);
  }

  /** 只画主视图这一页在时间 t 的画面 */
  render(t: number, fade = 1) {
    this.view.draw(t, fade);
  }

  /**
   * 准备好画面计划需要的页面：当前页进主视图，转场的上一页进副视图。
   * 已经装着的页面不会重建（只同步布局、动画等），所以每次画之前都可以放心调用。
   * chrome 查每一页的页码、页脚、Logo（core/footer 的 deckChrome），缺省都不画。
   */
  async prepare(plan: FramePlan, theme: Theme, chrome: ChromeLookup = noChrome) {
    const [main, other] = this.views;
    // 已经装着的页面换到它该在的视图里，免得重建：
    // 转场刚结束（副视图里正是当前页），或者刚开始（主视图里正是要退场的上一页）
    const wantsSwap =
      (other.slideId === plan.main.slide.id && main.slideId !== plan.main.slide.id) ||
      (!!plan.from && main.slideId === plan.from.slide.id && other.slideId !== plan.from.slide.id);
    if (wantsSwap) this.views.reverse();
    const jobs = [this.views[0].load(plan.main.slide, theme, chrome(plan.main.slide.id))];
    if (plan.from) jobs.push(this.views[1].load(plan.from.slide, theme, chrome(plan.from.slide.id)));
    await Promise.all(jobs);
  }

  /** 装着这一页、并且已经可以画的视图 */
  private viewOf(slideId: string): SlideView | undefined {
    return this.views.find((v) => v.ready && v.slideId === slideId);
  }

  /**
   * 按画面计划画一帧。页面还在准备时（prepare 没完成）不会画错页：
   * 当前页没准备好就保持上一帧，转场的上一页没准备好就先只画当前页。
   */
  renderPlan(plan: FramePlan) {
    const main = this.viewOf(plan.main.slide.id);
    if (!main) return;
    const other = plan.from && plan.transition ? this.viewOf(plan.from.slide.id) : undefined;
    if (plan.from && plan.transition && other && other !== main) {
      const [fromMorph, toMorph] = plan.transition.pairs?.length ? this.morphBoxes(plan, other, main) : [];
      const from = other.drawToTexture(plan.from.t, plan.from.fade, { morph: fromMorph, builds: plan.from.builds });
      const to = main.drawToTexture(plan.main.t, plan.main.fade, { morph: toMorph, builds: plan.main.builds });
      this.compositor.render(this.renderer, from, to, plan.transition.preset, plan.transition.progress, this.aspect, main.dipColor);
      // 合成完再把当前页摆回这一刻，保证之后的元素查询（选择框）对应这一帧
      main.pose(plan.main.t, { builds: plan.main.builds })();
      return;
    }
    main.draw(plan.main.t, plan.main.fade, { builds: plan.main.builds });
  }

  /** 导出视频：画这一帧之前，等画面里的视频跳到这一刻 */
  async settleMedia(plan: FramePlan): Promise<void> {
    const main = this.viewOf(plan.main.slide.id);
    const other = plan.from && plan.transition ? this.viewOf(plan.from.slide.id) : undefined;
    await Promise.all([
      main?.settleMedia(plan.main.t, { builds: plan.main.builds }),
      other && other !== main ? other.settleMedia(plan.from!.t, { builds: plan.from!.builds }) : undefined,
    ]);
  }

  /**
   * 平滑转场里配上对的元素此刻的框：从上一页的样子插值到这一页的样子。两页里同一个元素摆在同一个框里，
   * 两页的画面再叠化——内容一样的元素看起来就是一个东西在移动、缩放，内容变了的（改了颜色、文字）顺带渐变过去。
   */
  private morphBoxes(plan: FramePlan, fromView: SlideView, toView: SlideView): [Map<string, MorphBox>, Map<string, MorphBox>] {
    const k = easeInOutCubic(plan.transition!.progress);
    const fromBoxes = new Map<string, MorphBox>(), toBoxes = new Map<string, MorphBox>();
    for (const p of plan.transition!.pairs!) {
      const a = plan.from!.slide.objects?.find((o) => o.id === p.from);
      const b = plan.main.slide.objects?.find((o) => o.id === p.to);
      const sa = fromView.objectSize(p.from), sb = toView.objectSize(p.to);
      if (!a || !b || !sa || !sb) continue;
      const box = lerpBox(
        { x: a.x, y: a.y, w: sa.w, h: sa.h, rotation: a.rotation ?? 0 },
        { x: b.x, y: b.y, w: sb.w, h: sb.h, rotation: b.rotation ?? 0 }, k);
      fromBoxes.set(p.from, box);
      toBoxes.set(p.to, box);
    }
    return [fromBoxes, toBoxes];
  }

  /**
   * 读画布上一点的颜色（u、v 是 0~1 的画面坐标，v 向下），返回 #rrggbb。
   * 画布没有保留绘图缓冲，所以只在刚画完一帧、还在同一个任务里时读得到（Stage 的 onFrame 回调里）。
   */
  samplePixel(u: number, v: number): string {
    const gl = this.renderer.getContext();
    const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
    const x = Math.min(w - 1, Math.max(0, Math.floor(u * w)));
    const y = Math.min(h - 1, Math.max(0, Math.floor((1 - v) * h)));
    const px = new Uint8Array(4);
    this.renderer.setRenderTarget(null);
    gl.readPixels(x, y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    return '#' + [px[0], px[1], px[2]].map((c) => c.toString(16).padStart(2, '0')).join('');
  }

  dispose() {
    for (const v of this.views) v.dispose();
    this.compositor.dispose();
    this.renderer.dispose();
  }
}
