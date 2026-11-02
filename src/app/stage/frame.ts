import type { ScreenPoint } from '../../engine';
import { handleSign, type Handle } from '../../core/objects';

/**
 * 选择框在画布上的像素几何。SlideView 给出的是 0～1 的画面坐标，横竖比例不同，
 * 旋转过的框只有换成像素才是真正的矩形，所以选择框、手柄、文字编辑框都在这里换算。
 */

export type Px = [number, number];

export interface Frame {
  /** 四个角（像素）：左上、右上、右下、左下，跟着元素旋转 */
  corners: Px[];
  center: Px;
  /** 框的宽高（像素，沿元素自身方向量） */
  w: number;
  h: number;
  /** 旋转角（弧度，顺时针为正，和 CSS rotate 一致） */
  angle: number;
}

const mid = (a: Px, b: Px): Px => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
const len = (a: Px, b: Px) => Math.hypot(b[0] - a[0], b[1] - a[1]);

export function frameOf(corners: readonly ScreenPoint[], size: { w: number; h: number }): Frame {
  const c = corners.map(([x, y]): Px => [x * size.w, y * size.h]);
  return {
    corners: c,
    center: mid(c[0], c[2]),
    w: len(c[0], c[1]),
    h: len(c[0], c[3]),
    angle: Math.atan2(c[1][1] - c[0][1], c[1][0] - c[0][0]),
  };
}

/** 框某条边的中点（像素）：连接线的接点，跟着框旋转、透视 */
export function sideMidpoint(f: Frame, side: 'n' | 'e' | 's' | 'w'): Px {
  const [tl, tr, br, bl] = f.corners;
  switch (side) {
    case 'n': return mid(tl, tr);
    case 'e': return mid(tr, br);
    case 's': return mid(br, bl);
    case 'w': return mid(bl, tl);
  }
}

/** 几个框合在一起的外接框（不旋转），多选时整体缩放用 */
export function unionFrame(frames: readonly Frame[]): Frame | null {
  const pts = frames.flatMap((f) => f.corners);
  if (!pts.length) return null;
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  return { corners: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], center: [(x0 + x1) / 2, (y0 + y1) / 2], w: x1 - x0, h: y1 - y0, angle: 0 };
}

/** 框自身坐标系里的一点（像素，原点在中心，y 向下）在画布上的位置 */
export function framePoint(f: Frame, local: Px): Px {
  const c = Math.cos(f.angle), s = Math.sin(f.angle);
  return [f.center[0] + local[0] * c - local[1] * s, f.center[1] + local[0] * s + local[1] * c];
}

/** 手柄的位置（画面上方是 n） */
export function handlePoint(f: Frame, h: Handle): Px {
  const [sx, sy] = handleSign(h);
  return framePoint(f, [(sx * f.w) / 2, (-sy * f.h) / 2]);
}

/** 旋转手柄的位置：框的上边中点再往外 offset 像素 */
export function rotateHandlePoint(f: Frame, offset: number): Px {
  return framePoint(f, [0, -f.h / 2 - offset]);
}

/** 手柄的鼠标样式：按手柄在画面上的实际方向选（框转了 90° 时，上下手柄变成左右箭头） */
export function resizeCursor(f: Frame, h: Handle): string {
  const p = handlePoint(f, h);
  const deg = ((Math.atan2(p[1] - f.center[1], p[0] - f.center[0]) * 180) / Math.PI + 360) % 180;
  if (deg < 22.5 || deg >= 157.5) return 'ew-resize';
  if (deg < 67.5) return 'nwse-resize';
  if (deg < 112.5) return 'ns-resize';
  return 'nesw-resize';
}

/** 画 SVG 多边形用的点串 */
export const polygonPoints = (f: Frame) => f.corners.map((p) => p.join(',')).join(' ');
