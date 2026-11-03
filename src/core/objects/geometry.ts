import type { RichText, SlideObject } from '../model/types';
import { normalizeObject, normalizeRotation, SIZE_MIN } from './normalize';
import { resolveTextStyle } from './text';
import { CHART_TEXT_SIZE } from './chart';
import { DIAGRAM_TEXT_SIZE } from './diagram';
import { mapFormats } from '../richtext/rich';
import { cropOf, imagePlacement, type Size } from './image';
import type { ImageCrop } from '../model/types';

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
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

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

/**
 * 自由元素的框。线条没有存高度，文本框、表格的实际高度取决于文字（拉高了的框也不会比文字矮），
 * 这几种由调用方给出实际画出来的高度。
 */
export function objectBox(o: SlideObject, renderedHeight?: number): Box {
  let h: number;
  switch (o.kind) {
    case 'text': h = renderedHeight ?? o.h ?? 0; break;
    case 'line': h = renderedHeight ?? 0; break;
    case 'table': h = renderedHeight ?? o.rows.reduce((a, b) => a + b, 0); break;
    default: h = o.h;
  }
  return { x: o.x, y: o.y, w: o.w, h, rotation: o.rotation ?? 0 };
}

/** 富文本里单独设了字号的字按同样的倍数缩放 */
const scaleRuns = (rt: RichText, k: number): RichText => mapFormats(rt, (f) => (f.size ? { ...f, size: f.size * k } : f));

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
      next = { ...moved, style: { ...moved.style, size: s(moved.style.size) }, text: scaleRuns(moved.text, k) };
      if (moved.h !== undefined) next.h = s(moved.h);
      break;
    case 'table':
      next = {
        ...moved,
        rows: moved.rows.map(s),
        textStyle: { ...moved.textStyle, size: s(resolveTextStyle(moved.textStyle, 'cell').size) },
        cells: moved.cells.map((row) => row.map((cell) => ({ ...cell, text: scaleRuns(cell.text, k) }))),
      };
      break;
    case 'line':
      next = { ...moved, stroke: { ...moved.stroke, width: s(moved.stroke.width) } };
      break;
    case 'icon':
      next = { ...moved, h: s(moved.h) };
      break;
    case 'chart':
      next = { ...moved, h: s(moved.h), textSize: s(moved.textSize ?? CHART_TEXT_SIZE) };
      break;
    case 'diagram':
      next = { ...moved, h: s(moved.h), textSize: s(moved.textSize ?? DIAGRAM_TEXT_SIZE) };
      break;
    case 'model':
      next = { ...moved, h: s(moved.h) };
      break;
    case 'shape':
    case 'image':
    case 'video': {
      const scaled = { ...moved, h: s(moved.h) };
      if (scaled.radius !== undefined) scaled.radius = s(scaled.radius);
      if (scaled.kind !== 'video' && scaled.stroke) scaled.stroke = { ...scaled.stroke, width: s(scaled.stroke.width) };
      if (scaled.shadow) scaled.shadow = { ...scaled.shadow, blur: s(scaled.shadow.blur), dx: s(scaled.shadow.dx), dy: s(scaled.shadow.dy) };
      if (scaled.kind === 'shape') {
        if (scaled.text) {
          scaled.textStyle = { ...scaled.textStyle, size: s(resolveTextStyle(scaled.textStyle, 'shape').size) };
          scaled.text = scaleRuns(scaled.text, k);
        }
        if (scaled.glow) scaled.glow = { ...scaled.glow, size: s(scaled.glow.size) };
        if (scaled.innerShadow) scaled.innerShadow = { ...scaled.innerShadow, blur: s(scaled.innerShadow.blur) };
      }
      if (scaled.kind === 'image' && scaled.feather) scaled.feather = s(scaled.feather);
      next = scaled;
      break;
    }
  }
  return normalizeObject(next) ?? o;
}

/** 框的四个角（舞台坐标）：左上、右上、右下、左下，跟着框旋转 */
export function boxCorners(box: Box): Vec2[] {
  const w = box.w / 2, h = box.h / 2;
  return [toWorld(box, [-w, h]), toWorld(box, [w, h]), toWorld(box, [w, -h]), toWorld(box, [-w, -h])];
}

/** 线条的两个端点（舞台坐标）：起点、终点 */
export function lineEnds(o: { x: number; y: number; w: number; rotation?: number }): [Vec2, Vec2] {
  const box: Box = { x: o.x, y: o.y, w: o.w, h: 0, rotation: o.rotation ?? 0 };
  return [toWorld(box, [-o.w / 2, 0]), toWorld(box, [o.w / 2, 0])];
}

/**
 * 由两个端点得到线条的位置、长度和角度（拖线条端点时用）。step 有值时角度按步长取整（按住 Shift 时 15°），
 * 否则靠近水平、竖直、45° 时自动吸附，和旋转手柄的手感一致。吸附后终点沿新方向放在原来的距离上。
 */
export function lineFromEnds(start: Vec2, end: Vec2, step?: number): { x: number; y: number; w: number; rotation: number } {
  const dx = end[0] - start[0], dy = end[1] - start[1];
  const w = Math.max(SIZE_MIN, Math.hypot(dx, dy));
  let deg = (Math.atan2(-dy, dx) * 180) / Math.PI;
  if (step) deg = Math.round(deg / step) * step;
  else {
    const near = Math.round(deg / 45) * 45;
    if (Math.abs(deg - near) <= ROTATE_MAGNET) deg = near;
  }
  const a = rad(deg);
  const e: Vec2 = [start[0] + Math.cos(a) * w, start[1] - Math.sin(a) * w];
  return { x: (start[0] + e[0]) / 2, y: (start[1] + e[1]) / 2, w, rotation: normalizeRotation(deg) };
}

/** 几个点的外接框（舞台坐标，不旋转） */
export function boundsOf(points: readonly Vec2[]): Box {
  const xs = points.map((p) => p[0]), ys = points.map((p) => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: x1 - x0, h: y1 - y0, rotation: 0 };
}

/**
 * 拖一组元素外接框的角整体缩放：对角固定，倍数取鼠标在"对角 → 这个角"方向上的投影比例，
 * 所以斜着拖、横着拖都很顺。返回缩放的中心和倍数，交给 scaleObject 逐个缩放。
 */
export function groupScale(bounds: Box, handle: Handle, pointer: Vec2, minK = 0.05): { origin: Vec2; k: number } {
  const [sx, sy] = handleSign(handle);
  const origin: Vec2 = [bounds.x - sx * bounds.w / 2, bounds.y - sy * bounds.h / 2];
  const corner: Vec2 = [bounds.x + sx * bounds.w / 2, bounds.y + sy * bounds.h / 2];
  const v: Vec2 = [corner[0] - origin[0], corner[1] - origin[1]];
  const len2 = v[0] * v[0] + v[1] * v[1];
  if (len2 < 1e-9) return { origin, k: 1 };
  const k = ((pointer[0] - origin[0]) * v[0] + (pointer[1] - origin[1]) * v[1]) / len2;
  return { origin, k: Math.max(minK, k) };
}

/**
 * 裁剪模式里拖框的手柄：图片不动，框的这条边（这个角）跟着鼠标走，不能拖出图片。
 * 返回框的新位置、大小和新的裁剪设置。pointer 是舞台坐标。
 */
export function cropResize(box: Box, nat: Size, crop: ImageCrop | undefined, handle: Handle, pointer: Vec2) {
  const p = imagePlacement(box, nat, crop);
  const [sx, sy] = handleSign(handle);
  const q = toLocal(box, pointer);
  // 框的四条边（框坐标），被拖的边跟着鼠标，夹在图片范围里，也不越过对边
  let x0 = -box.w / 2, x1 = box.w / 2, y0 = -box.h / 2, y1 = box.h / 2;
  const ix0 = p.x - p.w / 2, ix1 = p.x + p.w / 2, iy0 = p.y - p.h / 2, iy1 = p.y + p.h / 2;
  if (sx > 0) x1 = clamp(q[0], x0 + SIZE_MIN, ix1);
  if (sx < 0) x0 = clamp(q[0], ix0, x1 - SIZE_MIN);
  if (sy > 0) y1 = clamp(q[1], y0 + SIZE_MIN, iy1);
  if (sy < 0) y0 = clamp(q[1], iy0, y1 - SIZE_MIN);
  const c: Vec2 = [(x0 + x1) / 2, (y0 + y1) / 2];
  const frame = { w: x1 - x0, h: y1 - y0 };
  const [x, y] = toWorld(box, c);
  return { x, y, w: frame.w, h: frame.h, crop: cropOf(frame, nat, { ...p, x: p.x - c[0], y: p.y - c[1] }) };
}
