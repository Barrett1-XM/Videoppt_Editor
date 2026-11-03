import * as THREE from 'three';
import type { ShadowStyle, StrokeStyle } from '../../core/model/types';
import type { LookStyle } from '../look';
import { canvasTexture } from '../kit/canvas';

/**
 * 把自由元素画进贴图的公共步骤：按大小建画布、投影、描边、做成平面网格。
 * 尺寸参数都是舞台单位，px 是每个舞台单位多少像素。
 */

/** 每个舞台单位的像素数上限（成片 1080p 时一个单位约 171 像素，留一点余量给推镜头） */
const PX_MAX = 220;
/** 贴图最长边 */
const TEXTURE_MAX = 2048;

export interface Sheet {
  canvas: HTMLCanvasElement;
  g: CanvasRenderingContext2D;
  px: number;
  /** 四周留白（舞台单位），给描边和投影 */
  pad: number;
  /** 内容区大小（舞台单位），画在 (pad, pad) 开始的位置 */
  w: number;
  h: number;
}

/** 建一张画布：内容区 w × h，四周留 pad；坐标已经平移到内容区左上角，单位是像素 */
export function makeSheet(w: number, h: number, pad: number): Sheet {
  const px = Math.min(PX_MAX, TEXTURE_MAX / Math.max(w + pad * 2, h + pad * 2));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(2, Math.ceil((w + pad * 2) * px));
  canvas.height = Math.max(2, Math.ceil((h + pad * 2) * px));
  const g = canvas.getContext('2d')!;
  g.translate(pad * px, pad * px);
  return { canvas, g, px, pad, w, h };
}

/** 把画布做成一张平面，中心对准内容区中心（留白不影响位置） */
export function sheetMesh(sheet: Sheet, opacity: number): THREE.Mesh {
  const mat = new THREE.MeshBasicMaterial({ map: canvasTexture(sheet.canvas), transparent: true, depthWrite: false, opacity, side: THREE.DoubleSide });
  const w = sheet.canvas.width / sheet.px, h = sheet.canvas.height / sheet.px;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  // 画布尺寸向上取整过，平面按实际像素换算，内容区中心相对平面中心的偏移要补回来
  mesh.position.set(w / 2 - (sheet.pad + sheet.w / 2), sheet.pad + sheet.h / 2 - h / 2, 0);
  return mesh;
}

/** 描边和投影需要的留白（舞台单位） */
export function paddingFor(stroke?: StrokeStyle, shadow?: ShadowStyle): number {
  const s = stroke ? stroke.width / 2 : 0;
  const d = shadow ? shadow.blur * 1.5 + Math.max(Math.abs(shadow.dx), Math.abs(shadow.dy)) : 0;
  return s + d + 0.02;
}

let probe: CanvasRenderingContext2D | null = null;

/** 任意 CSS 颜色加上透明度（投影颜色用） */
export function withAlpha(css: string, alpha: number): string {
  probe ??= document.createElement('canvas').getContext('2d')!;
  probe.fillStyle = '#000000';
  probe.fillStyle = css;
  const v = String(probe.fillStyle);
  if (v.startsWith('#')) {
    const n = parseInt(v.slice(1), 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
  }
  const m = v.match(/rgba?\(([^)]+)\)/);
  if (!m) return `rgba(0,0,0,${alpha})`;
  const [r, g, b, a = '1'] = m[1].split(',').map((x) => x.trim());
  return `rgba(${r},${g},${b},${Number(a) * alpha})`;
}

/** 设置投影（之后的 fill/stroke/drawImage 都带投影），返回关闭投影的函数 */
export function useShadow(g: CanvasRenderingContext2D, shadow: ShadowStyle | undefined, style: LookStyle, px: number): () => void {
  if (!shadow) return () => {};
  g.shadowColor = withAlpha(style.color(shadow.color), shadow.opacity);
  g.shadowBlur = shadow.blur * px;
  g.shadowOffsetX = shadow.dx * px;
  g.shadowOffsetY = shadow.dy * px;
  return () => {
    g.shadowColor = 'transparent';
    g.shadowBlur = 0;
    g.shadowOffsetX = 0;
    g.shadowOffsetY = 0;
  };
}

/** 按描边样式设置画笔（颜色、线宽、虚线、圆头） */
export function useStroke(g: CanvasRenderingContext2D, stroke: StrokeStyle, style: LookStyle, px: number) {
  const w = stroke.width * px;
  g.strokeStyle = style.color(stroke.color);
  g.lineWidth = w;
  g.lineJoin = 'round';
  g.lineCap = stroke.dash === 'dot' ? 'round' : 'butt';
  g.setLineDash(stroke.dash === 'dash' ? [w * 3, w * 2] : stroke.dash === 'dot' ? [0.01, w * 2] : []);
}

/** 圆角矩形的路径（左上角在原点）。和 kit/canvas 的 roundRect 画法一样（arcTo），各浏览器都支持 */
export function roundRectPath(w: number, h: number, r: number): Path2D {
  const p = new Path2D();
  p.moveTo(r, 0);
  p.arcTo(w, 0, w, h, r);
  p.arcTo(w, h, 0, h, r);
  p.arcTo(0, h, 0, 0, r);
  p.arcTo(0, 0, w, 0, r);
  p.closePath();
  return p;
}
