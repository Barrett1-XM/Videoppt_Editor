import * as THREE from 'three';
import type { SlideChrome } from '../core/footer';
import { stageFrame } from '../core/layout/aspect';
import type { LookStyle } from './look';
import { loadImage } from './assets';
import { ensureFonts } from './fonts';
import { canvasTexture } from './kit/canvas';
import { makeTextMaterial } from './kit/text';

/**
 * 页码、页脚、Logo 的画法（内容规则见 core/footer）。
 *
 * 它们贴在画面四角，不跟镜头运动：整层挂在镜头上（镜头的子节点），每一帧按镜头的视角、画面比例重新摆，
 * 所以推拉摇移时纹丝不动，换成 4:3、16:10 的屏幕也总在角上，不会被切掉。
 * 不参与入场动画，但跟着整页淡入淡出、转场（转场时上一页的页码随上一页离开）。
 *
 * 尺寸都按舞台单位写（画面高 6.3），和效果、自由元素一样。
 */

/** 离画面左右、上下边缘的距离 */
const MARGIN_X = 0.36;
const MARGIN_Y = 0.28;
/** 页脚文字和页码的字高（1080p 成片里约 26 像素） */
const TEXT_SIZE = 0.15;
/** Logo 最大的高和宽 */
const LOGO_MAX_H = 0.42;
const LOGO_MAX_W = 1.8;
/** 文字贴图里一个字高多少像素（成片 4K 时也清楚） */
const TEXT_PX = 96;
/** Logo 贴图最长边的像素 */
const LOGO_PX = 512;
/** 整层离镜头的距离：比近裁剪面远、比场景里的东西近；不做深度测试，画在最上面 */
const DISTANCE = 1;
const RENDER_ORDER = 10_000;

type Corner = 'tl' | 'tr' | 'bl' | 'br';

interface Part {
  mesh: THREE.Mesh;
  corner: Corner;
  w: number;
  h: number;
}

/** 画好、还没放进场景的一层（先画好再换上，不会出现新页面配旧页码的一帧） */
export interface ChromeParts {
  readonly parts: Part[];
}

export class ChromeLayer {
  readonly root = new THREE.Group();
  private parts: Part[] = [];

  constructor() {
    this.root.name = 'chrome';
  }

  /** 按这一页要显示的内容画好各部分。chrome 为空时得到一层空的 */
  static async build(chrome: SlideChrome | undefined, style: LookStyle): Promise<ChromeParts> {
    if (!chrome) return { parts: [] };
    const jobs: Promise<Part | undefined>[] = [];
    const text = (chrome.text ?? '') + (chrome.number ?? '');
    if (text) await ensureFonts([{ def: style.bodyFont, weight: style.bodyWeight }], text);
    const font = style.font('body', TEXT_PX);
    const color = style.textColor('muted');
    if (chrome.text) jobs.push(Promise.resolve(textPart(chrome.text, font, color, 'bl')));
    if (chrome.number) jobs.push(Promise.resolve(textPart(chrome.number, font, color, 'br')));
    if (chrome.logo) jobs.push(logoPart(chrome.logo, chrome.logoAt === 'top-left' ? 'tl' : 'tr'));
    const parts = (await Promise.all(jobs)).filter((p): p is Part => !!p);
    return { parts };
  }

  /** 画好了但用不上（期间又换了页）：释放掉 */
  static discard(parts: ChromeParts) {
    for (const p of parts.parts) disposeMesh(p.mesh);
  }

  /** 换上画好的一层，旧的释放掉 */
  apply(next: ChromeParts) {
    this.clear();
    this.parts = next.parts;
    for (const p of this.parts) this.root.add(p.mesh);
  }

  /** 按镜头此刻的视角和画面比例摆到四角（每帧画之前调用） */
  place(camera: THREE.PerspectiveCamera) {
    if (!this.parts.length) return;
    const viewH = 2 * DISTANCE * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    this.root.position.set(0, 0, -DISTANCE);
    // 页码层按整个画面的大小摆（舞台单位），画面比例不同时贴着真正的四角
    const frame = stageFrame(camera.aspect);
    this.root.scale.setScalar(viewH / frame.h);
    const halfW = frame.w / 2, halfH = frame.h / 2;
    for (const p of this.parts) {
      const left = p.corner === 'tl' || p.corner === 'bl';
      const top = p.corner === 'tl' || p.corner === 'tr';
      p.mesh.position.set(
        left ? -halfW + MARGIN_X + p.w / 2 : halfW - MARGIN_X - p.w / 2,
        top ? halfH - MARGIN_Y - p.h / 2 : -halfH + MARGIN_Y + p.h / 2,
        0,
      );
    }
  }

  clear() {
    for (const p of this.parts) {
      this.root.remove(p.mesh);
      disposeMesh(p.mesh);
    }
    this.parts = [];
  }
}

/** 一块面片：贴图按原比例，高 h（舞台单位） */
function plate(canvas: HTMLCanvasElement, w: number, h: number): THREE.Mesh {
  const mat = makeTextMaterial(canvasTexture(canvas));
  mat.depthTest = false;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  mesh.renderOrder = RENDER_ORDER;
  mesh.frustumCulled = false;
  return mesh;
}

function textPart(text: string, font: string, color: string, corner: Corner): Part {
  const c = document.createElement('canvas');
  const ctx = c.getContext('2d')!;
  ctx.font = font;
  const pad = Math.round(TEXT_PX * 0.1);
  c.width = Math.max(1, Math.ceil(ctx.measureText(text).width) + pad * 2);
  c.height = Math.round(TEXT_PX * 1.3);
  ctx.font = font; // 改了画布大小，字体要重新设
  ctx.fillStyle = color;
  ctx.textBaseline = 'middle';
  ctx.fillText(text, pad, c.height / 2);
  const scale = TEXT_SIZE / TEXT_PX;
  const w = c.width * scale, h = c.height * scale;
  return { mesh: plate(c, w, h), corner, w, h };
}

async function logoPart(src: string, corner: Corner): Promise<Part | undefined> {
  const img = await loadImage(src);
  if (!img || !img.naturalWidth || !img.naturalHeight) return undefined;
  const ratio = img.naturalWidth / img.naturalHeight;
  const h = Math.min(LOGO_MAX_H, LOGO_MAX_W / ratio);
  const w = h * ratio;
  const k = Math.min(1, LOGO_PX / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(img.naturalWidth * k));
  c.height = Math.max(1, Math.round(img.naturalHeight * k));
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
  return { mesh: plate(c, w, h), corner, w, h };
}

function disposeMesh(mesh: THREE.Mesh) {
  mesh.geometry.dispose();
  const mat = mesh.material as THREE.ShaderMaterial;
  (mat.uniforms.map.value as THREE.Texture | null)?.dispose();
  mat.dispose();
}
