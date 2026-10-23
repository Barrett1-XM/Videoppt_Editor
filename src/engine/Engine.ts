import * as THREE from 'three';
import type { Slide, Theme } from '../core/model/types';
import type { ElementLayouts } from '../core/layout/layout';
import { EffectCatalog } from '../core/effects/catalog';
import type { EffectInstance } from './types';
import { RendererRegistry } from './registry';
import { createPipeline } from './postprocessing';
import { loadImage } from './assets';
import { ElementSlots, type ScreenPoint, type ScreenRect } from './elements';

/**
 * 渲染引擎。一个 Engine 绑定一个 canvas，一次显示一页。
 * 预览、缩略图、放映、导出各用一个实例，但调用的是同一套效果代码。
 */
export class Engine {
  readonly renderer: THREE.WebGLRenderer;
  readonly camera = new THREE.PerspectiveCamera(35, 16 / 9, 0.1, 200);
  private scene = new THREE.Scene();
  private pipeline: ReturnType<typeof createPipeline>;
  private instance?: EffectInstance;
  private slots?: ElementSlots;
  private layouts?: ElementLayouts;
  private key = '';
  private loading = 0;

  constructor(readonly canvas: HTMLCanvasElement, width: number, height: number, opts: { preserveDrawingBuffer?: boolean } = {}) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: opts.preserveDrawingBuffer });
    this.renderer.setPixelRatio(1);
    this.scene.background = new THREE.Color(0x000000);
    this.pipeline = createPipeline(this.renderer, this.scene, this.camera, width, height);
    this.setSize(width, height);
  }

  setSize(w: number, h: number) {
    this.renderer.setSize(w, h, false);
    this.pipeline.composer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  /**
   * 加载一页。resolve 之后即可 render。
   * 内容（效果、文字、图片、主题）没变时只更新布局，不重建场景，所以拖动元素很轻。
   */
  async load(slide: Slide, theme: Theme) {
    const key = JSON.stringify([slide.effect, slide.props, theme]);
    if (key === this.key) {
      this.setLayout(slide.elements);
      return;
    }
    const token = ++this.loading;
    const meta = EffectCatalog.require(slide.effect);
    const renderer = RendererRegistry.require(slide.effect);
    const images: Record<string, HTMLImageElement | undefined> = {};
    for (const f of meta.fields) if (f.kind === 'image') images[f.key] = await loadImage(String(slide.props[f.key] ?? ''));
    if (document.fonts?.ready) await document.fonts.ready;
    if (token !== this.loading) return; // 期间又有新的加载请求，放弃这次
    this.clear();
    const slots = new ElementSlots(meta.elements.map((e) => e.key));
    this.instance = renderer.create(
      { camera: this.camera, accent: new THREE.Color(theme.accent), images, element: (k, a) => slots.create(k, a) },
      { ...meta.defaults, ...slide.props },
    );
    slots.assertComplete();
    this.layouts = slide.elements;
    slots.apply(this.layouts);
    this.slots = slots;
    this.scene.add(this.instance.root);
    this.key = key;
  }

  /** 只更新元素布局（拖动、缩放、隐藏），立即生效，下一次 render 就能看到 */
  setLayout(layouts: ElementLayouts | undefined) {
    this.layouts = layouts;
    this.slots?.apply(layouts);
  }

  // ---- 元素查询：都基于最近一次 render 时的镜头，给编辑器的选择框、点选和拖动用 ----

  /** 当前页可调整的元素 */
  elementKeys(): string[] {
    return this.slots?.keys() ?? [];
  }

  /** 元素在画面上的矩形（0~1 归一化坐标），隐藏时为 null */
  elementRect(key: string): ScreenRect | null {
    return this.slots?.screenRect(key, this.camera) ?? null;
  }

  /** 画面上某点处的元素 */
  pickElement(p: ScreenPoint): string | null {
    return this.slots?.pick(p, this.camera) ?? null;
  }

  /** 画面上的一次拖动对应的元素位移（舞台单位） */
  elementDragDelta(key: string, from: ScreenPoint, to: ScreenPoint): [number, number] {
    return this.slots?.dragDelta(key, from, to, this.camera) ?? [0, 0];
  }

  get ready() { return !!this.instance; }

  /** 画出当前页在时间 t 的一帧。fade 是整体亮度（0 黑场 ~ 1 正常） */
  render(t: number, fade = 1) {
    this.camera.position.set(0, 0, 10);
    this.camera.fov = 35;
    this.camera.lookAt(0, 0, 0);
    this.instance?.update(Math.max(0, t));
    this.camera.updateProjectionMatrix();
    this.pipeline.setFade(fade);
    this.pipeline.composer.render();
  }

  clear() {
    if (this.instance) {
      this.scene.remove(this.instance.root);
      this.instance.dispose();
      this.instance = undefined;
    }
    this.slots = undefined;
    this.key = '';
  }

  dispose() {
    this.clear();
    this.pipeline.composer.dispose();
    this.renderer.dispose();
  }
}
