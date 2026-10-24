import type { SlideObject } from '../model/types';
import { normalizeObject, normalizeRotation, SIZE_MIN } from './normalize';

/**
 * 自由元素的几何：坐标换算、拖手柄改大小、旋转、整体缩放。全部是纯函数，界面只负责把鼠标位置
 * 换算成舞台坐标再交给这里，所以规则可以单独测试。
 *
 * 坐标约定和文档一致：舞台坐标，y 向上；box 的 (x, y) 是中心；rotation 是度，顺时针为正。
 */

export type Vec2 = [number, number];

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
  rotation: number;
}

/** 八个缩放手柄：上下左右和四个角（n = 画面上方） */
export type Handle = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw';
export const CORNER_HANDLES: readonly Handle[] = ['nw', 'ne', 'se', 'sw'];
export const EDGE_HANDLES: readonly Handle[] = ['n', 'e', 's', 'w'];
export const isCorner = (h: Handle) => h.length === 2;

const rad = (deg: number) => (deg * Math.PI) / 180;

/** 舞台上的一点在 box 自身坐标系里的位置（原点在中心，跟着 box 一起转） */
export function toLocal(box: Box, p: Vec2): Vec2 {
  const a = rad(box.rotation), c = Math.cos(a), s = Math.sin(a);
  const dx = p[0] - box.x, dy = p[1] - box.y;
  return [dx * c - dy * s, dx * s + dy * c];
}

/** box 自身坐标系里的一点在舞台上的位置 */
export function toWorld(box: Box, p: Vec2): Vec2 {
  const a = rad(box.rotation), c = Math.cos(a), s = Math.sin(a);
  return [box.x + p[0] * c + p[1] * s, box.y - p[0] * s + p[1] * c];
}

/** 手柄在 box 自身坐标系里的方向：x 向右为 +1，y 向上为 +1，不动的轴为 0 */
export function handleSign(h: Handle): Vec2 {
  return [h.includes('e') ? 1 : h.includes('w') ? -1 : 0, h.includes('n') ? 1 : h.includes('s') ? -1 : 0];
}

export interface ResizeOptions {
  /** 拖角时保持宽高比（图片、图标缺省就保持；按住 Shift 反过来） */
  keepAspect?: boolean;
  minSize?: number;
}

/**
 * 拖动手柄 handle 到舞台上的点 pointer 后 box 的新位置和大小：对边（对角）保持不动。
 * 拖角并保持比例时，取两个方向里放大更多的那个，手感和常见设计软件一致。
 */
export function resizeBox(box: Box, handle: Handle, pointer: Vec2, o: ResizeOptions = {}): Pick<Box, 'x' | 'y' | 'w' | 'h'> {
  const min = o.minSize ?? SIZE_MIN;
  const [sx, sy] = handleSign(handle);
  const p = toLocal(box, pointer);
  const ax = -sx * box.w / 2, ay = -sy * box.h / 2;
  let w = sx ? Math.max(min, sx * (p[0] - ax)) : box.w;
  let h = sy ? Math.max(min, sy * (p[1] - ay)) : box.h;
  if (o.keepAspect && sx && sy) {
    const k = Math.max(w / box.w, h / box.h);
    w = Math.max(min, box.w * k);
    h = Math.max(min, box.h * k);
  }
  const [x, y] = toWorld(box, [sx ? ax + sx * w / 2 : 0, sy ? ay + sy * h / 2 : 0]);
  return { x, y, w, h };
}

/** 吸附到 45° 整数倍的范围（度） */
const ROTATE_MAGNET = 3;

/**
 * 旋转手柄拖到 pointer 时的角度：手柄在元素正上方，所以角度 = 从中心指向鼠标的方向和"正上方"的夹角。
 * step 有值时按步长取整（按住 Shift 时 15°）；否则靠近 0°、45°、90°…… 时自动吸附。
 */
export function rotationAt(box: Box, pointer: Vec2, step?: number): number {
  const dx = pointer[0] - box.x, dy = pointer[1] - box.y;
  let deg = (Math.atan2(dx, dy) * 180) / Math.PI;
  if (step) deg = Math.round(deg / step) * step;
  else {
    const near = Math.round(deg / 45) * 45;
    if (Math.abs(deg - near) <= ROTATE_MAGNET) deg = near;
  }
  return normalizeRotation(deg);
}

/** 自由元素的框：文本框和线条没有存高度，由调用方给出实际渲染的高度 */
export function objectBox(o: SlideObject, renderedHeight?: number): Box {
  const h = 'h' in o ? o.h : renderedHeight ?? 0;
  return { x: o.x, y: o.y, w: o.w, h, rotation: o.rotation ?? 0 };
}

/**
 * 以 origin 为中心把元素整体缩放 k 倍：位置、大小，以及跟大小有关的样式（字号、线宽、圆角、投影）一起缩放，
 * 所以缩放后看起来和原来一模一样，只是大了或小了。组合整体缩放、文本框拖角都用它。
 */
export function scaleObject(o: SlideObject, k: number, origin: Vec2): SlideObject {
  const s = (v: number) => v * k;
  const moved = { ...o, x: origin[0] + (o.x - origin[0]) * k, y: origin[1] + (o.y - origin[1]) * k, w: s(o.w) };
  let next: SlideObject;
  switch (moved.kind) {
    case 'text':
      next = { ...moved, style: { ...moved.style, size: s(moved.style.size) } };
      break;
    case 'line':
      next = { ...moved, stroke: { ...moved.stroke, width: s(moved.stroke.width) } };
      break;
    case 'icon':
      next = { ...moved, h: s(moved.h) };
      break;
    case 'shape':
    case 'image': {
      const scaled = { ...moved, h: s(moved.h) };
      if (scaled.radius !== undefined) scaled.radius = s(scaled.radius);
      if (scaled.stroke) scaled.stroke = { ...scaled.stroke, width: s(scaled.stroke.width) };
      if (scaled.shadow) scaled.shadow = { ...scaled.shadow, blur: s(scaled.shadow.blur), dx: s(scaled.shadow.dx), dy: s(scaled.shadow.dy) };
      if (scaled.kind === 'shape' && scaled.textStyle) scaled.textStyle = { ...scaled.textStyle, size: s(scaled.textStyle.size) };
      next = scaled;
      break;
    }
  }
  return normalizeObject(next) ?? o;
}
