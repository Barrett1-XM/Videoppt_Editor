import * as THREE from 'three';
import type { CameraKey, CameraSpec, Slide, Theme } from '../core/model/types';
import type { ElementLayouts } from '../core/layout/layout';
import { resolvePace, type EnterMotions } from '../core/motion/motion';
import { resolveCamera, type ResolvedCamera } from '../core/camera/camera';
import { EffectCatalog } from '../core/effects/catalog';
import { elementsOf, imageKey, resolveVariant, type EffectMeta } from '../core/effects/types';
import type { SlideProps } from '../core/model/types';
import type { EffectInstance } from './types';
import { RendererRegistry } from './registry';
import { createPipeline } from './postprocessing';
import { loadImage } from './assets';
import { ElementSlots, type ScreenPoint, type ScreenRect } from './elements';
import { cameraPose } from './camera/presets';
import { LookStyle } from './look';
import { ensureFonts } from './fonts';

/** 元素超出画面多少（占画面的比例）才算"出画"，切掉一点点边缘不提示 */
const FRAME_TOLERANCE = 0.02;
/** 出画检查的采样间隔（秒） */
const OUT_OF_FRAME_STEP = 0.25;

/**
 * 一页的三维场景：效果实例、元素槽位、镜头、后期管线。
 * Engine 持有两个 SlideView，转场时上一页和这一页各画在一个里面，再合成。
 */
export class SlideView {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(35, 16 / 9, 0.1, 200);
  readonly pipeline: ReturnType<typeof createPipeline>;
  /** 当前装着（已经可以画）哪一页。重建场景期间仍是旧页面，避免画错页 */
  slideId: string | null = null;
  private instance?: EffectInstance;
  private slots?: ElementSlots;
  private cameraSpec?: ResolvedCamera;
  private pace = 1;
  private key = '';
  private loading = 0;
  private background?: THREE.Texture;
  /** 黑场转场淡向的颜色（跟随画面风格） */
  dipColor: [number, number, number] = [0, 0, 0];

  constructor(renderer: THREE.WebGLRenderer, width: number, height: number) {
    this.scene.background = new THREE.Color(0x000000);
    this.pipeline = createPipeline(renderer, this.scene, this.camera, width, height);
  }

  setSize(w: number, h: number) {
    this.pipeline.composer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  /**
   * 加载一页。内容（效果、文字、图片、主题色）没变时只更新布局、入场动画、镜头和节奏，
   * 不重建场景，所以拖动、试动画都很轻。
   */
  async load(slide: Slide, theme: Theme) {
    this.setPace(theme.pace);
    const key = JSON.stringify([slide.effect, slide.variant, slide.props, slide.look, theme.accent, theme.look, theme.font]);
    if (key === this.key) {
      // 内容相同（同一页，或复制出来的页）：直接复用场景
      this.loading++; // 作废还没完成的其他加载
      this.slideId = slide.id;
      this.applyStyle(slide);
      return;
    }
    const token = ++this.loading;
    const meta = EffectCatalog.require(slide.effect);
    const renderer = RendererRegistry.require(slide.effect);
    const props = { ...meta.defaults, ...slide.props };
    const variant = resolveVariant(meta, slide.variant);
    const images = await loadImages(meta, props);
    const style = new LookStyle(slide.look ? { ...theme, look: slide.look } : theme);
    await ensureFonts([{ def: style.headingFont, weight: style.headingWeight }, { def: style.bodyFont, weight: style.bodyWeight }], allText(props));
    if (document.fonts?.ready) await document.fonts.ready;
    if (token !== this.loading) return; // 期间又有新的加载请求，放弃这次
    this.clear();
    this.background = style.backgroundTexture();
    this.scene.background = this.background;
    this.pipeline.setLook({ bloom: style.def.bloom, vignette: style.def.vignette, fadeColor: style.fadeColor() });
    this.dipColor = style.fadeColor();
    const slots = new ElementSlots(elementsOf(meta, props, variant));
    this.instance = renderer.create(
      {
        camera: this.camera, accent: style.accent, style, images, variant,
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
    this.setLayout(slide.elements);
    this.setMotions(slide.motions);
    this.setCamera(slide.camera);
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

  /**
   * 把场景摆到时间 t（真实时间）的样子：效果自己的动画 → 用户换的镜头 → 用户换的入场动画。
   * 返回还原函数，画完这一帧后调用。整体节奏只影响动画速度，不影响 t 本身。
   */
  pose(t: number): () => void {
    const at = Math.max(0, t) * this.pace;
    const cam = this.camera;
    cam.position.set(0, 0, 10);
    cam.fov = 35;
    cam.lookAt(0, 0, 0);
    this.instance?.update(at);
    if (this.cameraSpec) {
      const p = cameraPose(this.cameraSpec, at);
      cam.position.set(...p.pos);
      cam.fov = p.fov;
      cam.lookAt(...p.target);
    }
    cam.updateProjectionMatrix();
    return this.slots?.applyMotions(at) ?? (() => {});
  }

  /** 画出时间 t 的一帧。toTexture 为 true 时画到离屏贴图并返回（转场用） */
  draw(t: number, fade: number, toTexture: true): THREE.Texture;
  draw(t: number, fade: number, toTexture?: false): void;
  draw(t: number, fade: number, toTexture = false): THREE.Texture | void {
    const restore = this.pose(t);
    this.pipeline.setFade(fade);
    try {
      return toTexture ? this.pipeline.renderToTexture() : this.pipeline.renderToScreen();
    } finally {
      restore();
    }
  }

  // ---- 元素查询：基于最近一次 draw/pose 时的镜头 ----

  elementKeys(): string[] {
    return this.slots?.keys() ?? [];
  }

  elementRect(key: string): ScreenRect | null {
    return this.slots?.screenRect(key, this.camera) ?? null;
  }

  pickElement(p: ScreenPoint): string | null {
    return this.slots?.pick(p, this.camera) ?? null;
  }

  elementDragDelta(key: string, from: ScreenPoint, to: ScreenPoint): [number, number] {
    return this.slots?.dragDelta(key, from, to, this.camera) ?? [0, 0];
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
      fov: Math.round(cam.fov * 100) / 100,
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
        for (const k of this.elementKeys()) {
          if (out.has(k) || t * this.pace < this.slots.settledAt(k)) continue;
          const r = this.elementRect(k);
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
    this.slideId = null;
    this.key = '';
    this.background?.dispose();
    this.background = undefined;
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

/** 页面上所有文字（含列表），用来按需加载字体 */
function allText(props: SlideProps): string {
  return Object.values(props)
    .flatMap((v) => (Array.isArray(v) ? v.flatMap((it) => Object.values(it)) : [v]))
    .filter((v) => typeof v === 'string' && !v.startsWith('data:'))
    .join('');
}
