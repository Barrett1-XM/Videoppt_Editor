import * as THREE from 'three';
import type { MorphBox } from '../core/morph/morph';
import type { CameraKey, CameraSpec, MotionLevel, Slide, SlideBackground, Theme } from '../core/model/types';
import type { ElementLayouts } from '../core/layout/layout';
import { resolvePace, type EnterMotions } from '../core/motion/motion';
import { motionAmplitude, resolveMotionLevel } from '../core/motion/intensity';
import { holdTime } from './timeline';
import { resolveCamera, type ResolvedCamera } from '../core/camera/camera';
import { EffectCatalog } from '../core/effects/catalog';
import { elementsOf, imageKey, resolveVariant, type EffectMeta } from '../core/effects/types';
import type { SlideProps } from '../core/model/types';
import type { EffectInstance } from './types';
import { RendererRegistry } from './registry';
import { createPipeline } from './postprocessing';
import { loadImage, loadModel } from './assets';
import { studioEnvironment } from './studio';
import { ElementSlots } from './elements';
import { ObjectLayer, type ObjectSize, type Suppression } from './objects/ObjectLayer';
import type { MediaMode } from './objects/media';
import { rectOfPoints, screenToPlane, type ScreenPoint, type ScreenRect, type TextLineRect } from './stageGeometry';
import { objectIdOf, objectRef } from '../core/objects/items';
import { cameraPose } from './camera/presets';
import { STANDARD_DISTANCE, STANDARD_FOV, fitFov } from './camera/fit';
import { LookStyle } from './look';
import { slideTheme } from '../core/looks/catalog';
import { ensureFonts } from './fonts';
import { backgroundTexture } from './background';
import { DECOR_TAG } from './kit/backdrop';
import { ChromeLayer } from './chrome';
import type { SlideChrome } from '../core/footer';
import { LAYOUT_PLAYBACK, tracksFor, type BuildPlayback } from '../core/builds/schedule';

/** 静态强度下点击动画用的时间：已经点过的步都当作早已播完 */
const BUILDS_SETTLED = 1e4;

/** 摆一帧画面时的选项 */
export interface PoseOptions {
  /** 平滑转场里配上对的自由元素此刻的框 */
  morph?: ReadonlyMap<string, MorphBox>;
  /** 点击动画怎么播（见 core/builds）；缺省不播，所有东西都在原位 */
  builds?: BuildPlayback;
}

/** 元素超出画面多少（占画面的比例）才算"出画"，切掉一点点边缘不提示 */
const FRAME_TOLERANCE = 0.02;
/** 出画检查的采样间隔（秒） */
const OUT_OF_FRAME_STEP = 0.25;

/**
 * 一页的三维场景：效果实例、元素槽位、镜头、后期管线。
 * Engine 持有两个 SlideView，转场时上一页和这一页各画在一个里面，再合成。
 */
/** 画面比例相差超过这个比例才算"换了比例"（几种比例之间至少差 10%） */
const ASPECT_TOLERANCE = 0.02;

/** 视频元素的播放方式（见 objects/media.ts）：mode 缺省 poster（只画封面）；audio 让视频出声 */
export interface MediaOptions {
  mode?: MediaMode;
  audio?: boolean;
}

export class SlideView {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(35, 16 / 9, 0.1, 200);
  readonly pipeline: ReturnType<typeof createPipeline>;
  /** 当前装着（已经可以画）哪一页。重建场景期间仍是旧页面，避免画错页 */
  slideId: string | null = null;
  private instance?: EffectInstance;
  private slots?: ElementSlots;
  /** 自由元素层（叠在效果之上）；换页时整层换新，同一页内的编辑在原层上增量更新 */
  private objects?: ObjectLayer;
  /** 正在画面上直接编辑文字的自由元素（换页、重建场景后照样不画它） */
  private suppressed: Suppression | null = null;
  /** 当前内容用的画面风格，自由元素按它画 */
  private style?: LookStyle;
  private styleKey = '';
  private cameraSpec?: ResolvedCamera;
  private pace = 1;
  /** 动效强度（core/motion/intensity.ts）和它的幅度倍数 */
  private level: MotionLevel = 'standard';
  private amplitude = 1;
  /** 这一页的时长（秒）：静态时停在它的定格时刻，克制、强烈时以定格时的机位为准缩放镜头运动 */
  private duration = 0;
  private key = '';
  private loading = 0;
  private background?: THREE.Texture;
  /** 当前背景贴图对应的 [页面背景, 风格]，没变就不重画 */
  private backgroundKey = '';
  /** 当前页面的背景设置 */
  private backgroundSpec?: SlideBackground;
  /**
   * 画面比例：效果里铺满画面的东西、背景贴图按它画。只在比例真的变了（换了画面比例设置）时更新，
   * 窗口缩放时像素取整带来的细小差别不算。
   */
  private frameAspect: number;
  /** 最近一次加载的参数：画面比例变了时按新比例重新加载 */
  private lastLoad?: Parameters<SlideView['load']>;
  /** 镜头按 16:9 设计时的视角（画面比例换算之前），记关键帧用 */
  private designFov = 35;
  /** 页码、页脚、Logo（挂在镜头上，见 chrome.ts） */
  private readonly chrome = new ChromeLayer();
  /** 当前页码层对应的 [内容, 风格]，没变就不重画 */
  private chromeKey = '';
  /** 当前页面（点击动画按它排程：要知道哪些东西还在） */
  private page?: Slide;
  /** 黑场转场淡向的颜色（跟随画面风格） */
  dipColor: [number, number, number] = [0, 0, 0];

  constructor(private readonly renderer: THREE.WebGLRenderer, width: number, height: number, private readonly media: MediaOptions = {}) {
    this.scene.background = new THREE.Color(0x000000);
    // 镜头放进场景，挂在它上面的页码层才会被画出来
    this.scene.add(this.camera);
    this.camera.add(this.chrome.root);
    this.pipeline = createPipeline(renderer, this.scene, this.camera, width, height);
    this.frameAspect = width / height;
  }

  setSize(w: number, h: number) {
    this.pipeline.composer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    if (Math.abs(w / h - this.frameAspect) / this.frameAspect > ASPECT_TOLERANCE) {
      this.frameAspect = w / h;
      // 换了画面比例：全屏照片、背景这些按比例画的东西要重画，整页按新比例重新加载
      this.key = '';
      if (this.lastLoad) void this.load(...this.lastLoad);
    }
  }

  /** 背景贴图的缓存键：内容、风格和画面比例 */
  private bgKey(bg: SlideBackground | undefined) {
    return JSON.stringify([bg, this.styleKey, Math.round(this.frameAspect * 1000)]);
  }

  /**
   * 加载一页。效果的内容（效果、文字、图片、主题色）没变时只更新布局、入场动画、镜头和节奏，
   * 自由元素也只重画改过的那几个，不重建场景，所以拖动、试动画、改格式都很轻。
   * 返回时这一页（包括自由元素的文字、图片，页码、页脚、Logo）已经全部画好。
   * chrome 是这一页要显示的页码、页脚、Logo（见 core/footer），没有就不画。
   */
  async load(slide: Slide, theme: Theme, chrome?: SlideChrome) {
    this.lastLoad = [slide, theme, chrome];
    this.setPace(theme.pace);
    this.setMotionLevel(theme.motion);
    this.duration = slide.duration;
    const key = JSON.stringify([slide.effect, slide.variant, slide.props, slide.look, theme.accent, theme.look, theme.font]);
    if (key === this.key && this.objects && this.style) {
      // 内容相同（同一页，或复制出来的页）：直接复用场景
      const token = ++this.loading; // 作废还没完成的其他加载
      this.slideId = slide.id;
      this.applyStyle(slide);
      await Promise.all([
        this.objects.sync(slide.objects, this.style, this.styleKey),
        this.setBackground(slide.background, token),
        this.setChrome(chrome, token),
      ]);
      return;
    }
    const token = ++this.loading;
    const meta = EffectCatalog.require(slide.effect);
    const renderer = RendererRegistry.require(slide.effect);
    const props = { ...meta.defaults, ...slide.props };
    const variant = resolveVariant(meta, slide.variant);
    const [images, models] = await Promise.all([loadImages(meta, props), loadModels(meta, props)]);
    const style = new LookStyle(slideTheme(theme, slide));
    await ensureFonts([{ def: style.headingFont, weight: style.headingWeight }, { def: style.bodyFont, weight: style.bodyWeight }], allText(props));
    if (document.fonts?.ready) await document.fonts.ready;
    if (token !== this.loading) return; // 期间又有新的加载请求，放弃这次
    // 自由元素先在场景外画好，再和效果一起换上，不会出现"新页面配旧元素"的一帧
    const styleKey = JSON.stringify([slide.look, theme.accent, theme.look, theme.font]);
    const objects = new ObjectLayer({
      renderer: this.renderer, environment: studioEnvironment(this.renderer), media: this.media.mode ?? 'poster', audio: !!this.media.audio,
    });
    const [background, chromeParts] = await Promise.all([
      backgroundTexture(slide.background, style, this.frameAspect),
      ChromeLayer.build(chrome, style),
      objects.sync(slide.objects, style, styleKey),
    ]);
    if (token !== this.loading) { objects.clear(); background.dispose(); ChromeLayer.discard(chromeParts); return; }
    this.clear();
    this.objects = objects;
    objects.suppress(this.suppressed);
    this.style = style;
    this.styleKey = styleKey;
    this.scene.add(objects.root);
    this.background = background;
    this.backgroundSpec = slide.background;
    this.backgroundKey = this.bgKey(slide.background);
    this.scene.background = background;
    this.chrome.apply(chromeParts);
    this.chromeKey = JSON.stringify([chrome, styleKey]);
    this.pipeline.setLook({ bloom: style.def.bloom, vignette: style.def.vignette, fadeColor: style.fadeColor() });
    this.dipColor = style.fadeColor();
    const slots = new ElementSlots(elementsOf(meta, props, variant));
    this.instance = renderer.create(
      {
        camera: this.camera, accent: style.accent, style, images, models, variant, aspect: this.frameAspect,
        environment: studioEnvironment(this.renderer),
        element: (k, a) => slots.create(k, a),
        entranceTime: (k, t) => slots.entranceTime(k, t),
      },
      props,
    );
    slots.assertComplete();
    this.slots = slots;
    this.applyStyle(slide);
    this.scene.add(this.instance.root);
    this.slideId = slide.id;
    this.key = key;
  }

  private applyStyle(slide: Slide) {
    this.page = slide;
    this.setLayout(slide.elements);
    this.setMotions(slide.motions);
    this.setCamera(slide.camera);
    this.setDecor(slide.background?.decor !== false);
  }

  /**
   * 换页面背景（不重建场景）。图片要先加载、画好再换上，期间又有新的加载就放弃这次。
   * token 是发起时的加载序号。
   */
  private async setBackground(bg: SlideBackground | undefined, token: number) {
    if (!this.style) return;
    this.backgroundSpec = bg;
    const key = this.bgKey(bg);
    if (key === this.backgroundKey) return;
    const tex = await backgroundTexture(bg, this.style, this.frameAspect);
    if (token !== this.loading || key !== this.bgKey(this.backgroundSpec)) { tex.dispose(); return; }
    this.background?.dispose();
    this.background = tex;
    this.backgroundKey = key;
    this.scene.background = tex;
  }

  /** 换页码、页脚、Logo（不重建场景），规则同 setBackground */
  private async setChrome(chrome: SlideChrome | undefined, token: number) {
    if (!this.style) return;
    const key = JSON.stringify([chrome, this.styleKey]);
    if (key === this.chromeKey) return;
    const parts = await ChromeLayer.build(chrome, this.style);
    if (token !== this.loading) { ChromeLayer.discard(parts); return; }
    this.chrome.apply(parts);
    this.chromeKey = key;
  }

  /** 显示或隐藏画面风格的背景装饰（粒子、光斑、网格……），见 kit/backdrop.ts */
  private setDecor(visible: boolean) {
    this.instance?.root.traverse((o) => {
      if (o.userData[DECOR_TAG]) o.visible = visible;
    });
  }

  get ready() { return !!this.instance; }

  setLayout(layouts: ElementLayouts | undefined) {
    this.slots?.apply(layouts);
  }

  setMotions(motions: EnterMotions | undefined) {
    this.slots?.setMotions(motions);
  }

  setCamera(spec: CameraSpec | undefined) {
    this.cameraSpec = spec ? resolveCamera(spec) : undefined;
  }

  setPace(pace: number | undefined) {
    this.pace = resolvePace(pace);
  }

  setMotionLevel(level: MotionLevel | undefined) {
    this.level = resolveMotionLevel(level);
    this.amplitude = motionAmplitude(level);
  }

  /**
   * 把场景摆到时间 t（真实时间）的样子：效果自己的动画 → 用户换的镜头 → 用户换的入场动画 → 点击动画。
   * 返回还原函数，画完这一帧后调用。整体节奏只影响动画速度，不影响 t 本身。
   *
   * 动效强度：静态时不管 t 是多少都停在定格时刻，已经点过的点击动画直接是播完的样子；
   * 克制、强烈时镜头相对定格时的机位按幅度缩放（所以停住的画面和标准一样），入场动作的位移也按幅度缩放。
   */
  pose(t: number, opts: PoseOptions = {}): () => void {
    const { morph, builds = LAYOUT_PLAYBACK } = opts;
    const hold = holdTime(this.duration) * this.pace;
    const at = this.level === 'static' ? hold : Math.max(0, t) * this.pace;
    const bt = this.level === 'static' ? BUILDS_SETTLED : at;
    // 点击动画要在效果 update 之前设好：要等点击才出现的元素，效果自带的入场直接跳到结束
    const tracks = this.page ? tracksFor(this.page, builds, hold, this.pace) : new Map();
    this.slots?.setTracks(tracks);
    const cam = this.camera;
    const amp = this.amplitude;
    const rest = amp !== 1 && this.level !== 'static' ? this.restCamera(hold) : undefined;
    this.placeCamera(at);
    if (rest) {
      cam.position.lerpVectors(rest.position, cam.position, amp);
      cam.quaternion.slerpQuaternions(rest.quaternion, cam.quaternion, amp);
      cam.fov = THREE.MathUtils.clamp(rest.fov + (cam.fov - rest.fov) * amp, 5, 120);
    }
    this.designFov = cam.fov;
    cam.fov = fitFov(cam.fov, cam.aspect);
    cam.updateProjectionMatrix();
    this.chrome.place(cam);
    this.objects?.pin(cam);
    const undoElements = this.slots?.applyMotions(at, amp, bt);
    const undoObjects = this.objects?.applyMotions(at, amp, morph, tracks, bt, { real: Math.max(0, t), pace: this.pace });
    const undoMorph = morph && this.objects?.applyMorph(morph);
    return () => { undoMorph?.(); undoObjects?.(); undoElements?.(); };
  }

  /** 镜头在动画时间 at 的位置：效果自己的镜头，用户换了镜头时用用户的 */
  private placeCamera(at: number) {
    const cam = this.camera;
    cam.position.set(0, 0, STANDARD_DISTANCE);
    cam.fov = STANDARD_FOV;
    cam.lookAt(0, 0, 0);
    this.instance?.update(at);
    if (this.cameraSpec) {
      const p = cameraPose(this.cameraSpec, at);
      cam.position.set(...p.pos);
      cam.fov = p.fov;
      cam.lookAt(...p.target);
    }
  }

  /** 定格时刻的机位（动效强度缩放镜头运动的基准），存进复用的对象里 */
  private restCamera(at: number) {
    this.placeCamera(at);
    const r = this.rest;
    r.position.copy(this.camera.position);
    r.quaternion.copy(this.camera.quaternion);
    r.fov = this.camera.fov;
    return r;
  }
  private readonly rest = { position: new THREE.Vector3(), quaternion: new THREE.Quaternion(), fov: 35 };

  /** 导出时：把这一页摆到时间 t，等视频跳到这一刻（之后再 draw） */
  async settleMedia(t: number, opts: PoseOptions = {}): Promise<void> {
    if (!this.objects) return;
    this.pose(t, opts)();
    await this.objects.settleMedia();
  }

  /** 画出时间 t 的一帧到屏幕 */
  draw(t: number, fade: number, opts: PoseOptions = {}): void {
    const restore = this.pose(t, opts);
    this.pipeline.setFade(fade);
    try {
      this.pipeline.renderToScreen();
    } finally {
      restore();
    }
  }

  /** 画出时间 t 的一帧到离屏贴图并返回（转场时两页各画一张再合成） */
  drawToTexture(t: number, fade: number, opts: PoseOptions = {}): THREE.Texture {
    const restore = this.pose(t, opts);
    this.pipeline.setFade(fade);
    try {
      return this.pipeline.renderToTexture();
    } finally {
      restore();
    }
  }

  // ---- 页面里的东西（效果元素 + 自由元素，引用见 core/objects/items.ts）：基于最近一次 draw/pose 时的镜头 ----

  /** 所有可以选中的东西：自由元素（上层在前）、效果元素 */
  itemRefs(): string[] {
    return [...(this.objects?.idsTopFirst().map(objectRef) ?? []), ...(this.slots?.keys() ?? [])];
  }

  /** 在画面上的外接矩形；隐藏、还没画好、在镜头后面时返回 null */
  itemRect(ref: string): ScreenRect | null {
    const id = objectIdOf(ref);
    if (id) return this.objects?.rect(id, this.camera) ?? null;
    return this.slots?.screenRect(ref, this.camera) ?? null;
  }

  /** 效果元素里每一行字在画面上的矩形和字号（见 ElementSlots.textLineRects） */
  textLineRects(ref: string): TextLineRect[] {
    return objectIdOf(ref) ? [] : this.slots?.textLineRects(ref, this.camera) ?? [];
  }

  /**
   * 选择框的四个角（左上、右上、右下、左下）：自由元素跟着自身旋转，效果元素就是外接矩形的四个角。
   */
  itemCorners(ref: string): ScreenPoint[] | null {
    const id = objectIdOf(ref);
    if (id) return this.objects?.corners(id, this.camera) ?? null;
    const r = this.slots?.screenRect(ref, this.camera);
    return r ? [[r.x, r.y], [r.x + r.w, r.y], [r.x + r.w, r.y + r.h], [r.x, r.y + r.h]] : null;
  }

  /** 画面上这一点处的东西：自由元素在上层，优先；其次是效果元素（重叠时取面积最小的） */
  pickItem(p: ScreenPoint): string | null {
    const id = this.objects?.pick(p, this.camera);
    if (id) return objectRef(id);
    return this.slots?.pick(p, this.camera) ?? null;
  }

  /** 画面上从 from 到 to 的拖动，换算成这个东西位置（见 itemPosition）的变化，舞台单位 */
  itemDragDelta(ref: string, from: ScreenPoint, to: ScreenPoint): [number, number] {
    const id = objectIdOf(ref);
    if (id) return this.objects?.dragDelta(id, from, to, this.camera) ?? [0, 0];
    return this.slots?.dragDelta(ref, from, to, this.camera) ?? [0, 0];
  }

  /** 自由元素框的实际大小（文本框的高度由内容决定） */
  objectSize(id: string): ObjectSize | null {
    return this.objects?.size(id) ?? null;
  }

  /** 画面上的点在舞台平面（z = 0，自由元素所在的平面）上的位置 */
  stagePoint(p: ScreenPoint): [number, number] | null {
    const hit = screenToPlane(p, 0, this.camera);
    return hit ? [hit.x, hit.y] : null;
  }

  /** 一组东西的外接矩形 */
  itemsRect(refs: readonly string[]): ScreenRect | null {
    const pts = refs.flatMap((r) => this.itemCorners(r) ?? []);
    return rectOfPoints(pts);
  }

  /**
   * 暂时不画某个自由元素（画面上直接编辑文字时，编辑框盖在它的位置上）；编辑表格的一格时只不画那一格的字。
   * 返回的 Promise 在画面准备好以后兑现（表格要重画）。
   */
  suppressObject(target: Suppression | null): Promise<void> {
    this.suppressed = target;
    return this.objects?.suppress(target) ?? Promise.resolve();
  }

  /**
   * 时间 t（真实时间）时的机位，写成镜头关键帧（高级模式里"在当前时间添加关键帧"用）。
   * 看向点取视线和画面所在平面（z = 0）的交点。
   */
  cameraAt(t: number): CameraKey {
    const restore = this.pose(t);
    restore();
    const cam = this.camera;
    const dir = cam.getWorldDirection(new THREE.Vector3());
    const dist = Math.abs(dir.z) > 1e-3 ? -cam.position.z / dir.z : 10;
    const target = cam.position.clone().addScaledVector(dir, dist > 0 ? dist : 10);
    const r = (v: number) => Math.round(v * 1000) / 1000;
    return {
      t: Math.round(t * this.pace * 100) / 100, // 关键帧和入场动画一样用动画时间（受整体节奏影响）
      pos: [r(cam.position.x), r(cam.position.y), r(cam.position.z)],
      target: [r(target.x), r(target.y), r(target.z)],
      fov: Math.round(this.designFov * 100) / 100,
    };
  }

  /**
   * 出画检查：用户换了镜头后，有没有元素在停稳之后被镜头切到画面外（例如环绕幅度太大，标题被切掉一半）。
   * 在整页时长里每隔 OUT_OF_FRAME_STEP 秒采样一次；没换镜头时不检查（效果自带的镜头是设计好的）。
   */
  elementsOutOfFrame(duration: number): string[] {
    if (!this.slots || !this.cameraSpec) return [];
    const out = new Set<string>();
    for (let t = 0; t <= duration; t += OUT_OF_FRAME_STEP) {
      const restore = this.pose(t);
      try {
        for (const k of this.itemRefs()) {
          const id = objectIdOf(k);
          const settled = id ? this.objects?.settledAt(id) ?? 0 : this.slots.settledAt(k);
          if (out.has(k) || t * this.pace < settled) continue;
          const r = this.itemRect(k);
          const tol = FRAME_TOLERANCE;
          if (r && (r.x < -tol || r.y < -tol || r.x + r.w > 1 + tol || r.y + r.h > 1 + tol)) out.add(k);
        }
      } finally {
        restore();
      }
    }
    return [...out];
  }

  clear() {
    if (this.instance) {
      this.scene.remove(this.instance.root);
      this.instance.dispose();
      this.instance = undefined;
    }
    this.slots = undefined;
    if (this.objects) {
      this.scene.remove(this.objects.root);
      this.objects.clear();
      this.objects = undefined;
    }
    this.style = undefined;
    this.slideId = null;
    this.key = '';
    this.background?.dispose();
    this.background = undefined;
    this.backgroundKey = '';
    this.chrome.clear();
    this.chromeKey = '';
    this.scene.background = new THREE.Color(0x000000);
  }

  dispose() {
    this.clear();
    this.pipeline.composer.dispose();
  }
}

/**
 * 加载一页用到的所有图片。普通图片字段的键是字段名；列表里的图片键是 "列表名.序号.字段名"
 * （例如 members.0.photo），见 imageKey。
 */
async function loadImages(meta: EffectMeta, props: SlideProps) {
  const jobs: [string, string][] = [];
  for (const f of meta.fields) {
    if (f.kind === 'image') jobs.push([f.key, String(props[f.key] ?? '')]);
    if (f.kind === 'list') {
      const items = Array.isArray(props[f.key]) ? (props[f.key] as Record<string, unknown>[]) : [];
      for (const sub of f.fields) if (sub.kind === 'image') items.forEach((it, i) => jobs.push([imageKey(f.key, i, sub.key), String(it[sub.key] ?? '')]));
    }
  }
  const loaded = await Promise.all(jobs.map(([, src]) => loadImage(src)));
  return Object.fromEntries(jobs.map(([k], i) => [k, loaded[i]])) as Record<string, HTMLImageElement | undefined>;
}

/** 加载一页用到的 3D 模型（model 类型字段），每页拿到自己的副本 */
async function loadModels(meta: EffectMeta, props: SlideProps) {
  const fields = meta.fields.filter((f) => f.kind === 'model');
  const loaded = await Promise.all(fields.map((f) => loadModel(String(props[f.key] ?? ''))));
  return Object.fromEntries(fields.map((f, i) => [f.key, loaded[i]])) as Record<string, THREE.Object3D | undefined>;
}

/** 页面上所有文字（含列表），用来按需加载字体 */
function allText(props: SlideProps): string {
  return Object.values(props)
    .flatMap((v) => (Array.isArray(v) ? v.flatMap((it) => Object.values(it)) : [v]))
    .filter((v) => typeof v === 'string' && !v.startsWith('data:'))
    .join('');
}
