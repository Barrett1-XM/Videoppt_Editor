import type { AspectId } from '../../../core/model/types';
import { ASPECTS, stageFrame } from '../../../core/layout/aspect';
import { child, num, type XNode } from './xml';

/**
 * PowerPoint 的坐标 → 舞台坐标。
 *
 * PowerPoint 用 EMU（1 英寸 = 914400），原点在页面左上角、y 向下；舞台原点在画面中心、y 向上。
 * 页面按最接近的画面比例放进整个画面（stageFrame），等比缩放、居中，所以 4:3 的旧幻灯片也不会变形。
 */

/** 一个元素的框（EMU）：左上角、大小、旋转（度，顺时针）、翻转 */
export interface Frame {
  x: number;
  y: number;
  cx: number;
  cy: number;
  rot: number;
  flipH: boolean;
  flipV: boolean;
}

/** 一磅是多少 EMU */
export const EMU_PER_PT = 12700;
/** 旋转角度、渐变角度的单位：1/60000 度 */
const ANGLE_UNIT = 60000;

/** 读 a:xfrm / p:xfrm；没有位置或大小时返回 undefined（由版式、母版上的占位符补） */
export function readXfrm(x: XNode | undefined): Frame | undefined {
  const off = child(x, 'a:off');
  const ext = child(x, 'a:ext');
  if (!off || !ext) return undefined;
  return {
    x: num(off, 'x', 0)!,
    y: num(off, 'y', 0)!,
    cx: Math.max(0, num(ext, 'cx', 0)!),
    cy: Math.max(0, num(ext, 'cy', 0)!),
    rot: num(x, 'rot', 0)! / ANGLE_UNIT,
    flipH: x?.attrs.flipH === '1',
    flipV: x?.attrs.flipV === '1',
  };
}

export const angleOf = (v: number | undefined) => (v ?? 0) / ANGLE_UNIT;

/** 最接近这个页面形状的画面比例 */
export function nearestAspect(cx: number, cy: number): AspectId {
  const r = cx / Math.max(1, cy);
  let best = ASPECTS[0];
  for (const a of ASPECTS) if (Math.abs(Math.log(a.ratio / r)) < Math.abs(Math.log(best.ratio / r))) best = a;
  return best.id;
}

/** 舞台上的一个框：中心、大小、旋转（和 ObjectBase 一样） */
export interface StageBox {
  x: number;
  y: number;
  w: number;
  h: number;
  rotation: number;
}

export class PageMapper {
  /** 1 EMU 是多少舞台单位 */
  readonly k: number;
  private readonly left: number;
  private readonly top: number;

  constructor(readonly cx: number, readonly cy: number, ratio: number) {
    const f = stageFrame(ratio);
    this.k = Math.min(f.w / cx, f.h / cy);
    this.left = -(cx * this.k) / 2;
    this.top = (cy * this.k) / 2;
  }

  /** EMU 长度 → 舞台长度 */
  len(emu: number): number {
    return emu * this.k;
  }

  /** 磅 → 舞台长度（字号、线宽） */
  pt(pt: number): number {
    return pt * EMU_PER_PT * this.k;
  }

  /** 页面上的点（EMU）→ 舞台坐标 */
  point(x: number, y: number): [number, number] {
    return [this.left + x * this.k, this.top - y * this.k];
  }

  box(f: Frame): StageBox {
    const [x, y] = this.point(f.x + f.cx / 2, f.y + f.cy / 2);
    return { x, y, w: this.len(f.cx), h: this.len(f.cy), rotation: f.rot };
  }
}

/**
 * 组合的坐标变换：组合里的元素用组合自己的"子坐标"（chOff/chExt），换算到外面一层的坐标。
 * 组合本身转了角度时，里面每个元素的中心绕组合中心转过去，元素自己也多转这么多。
 */
export type FrameMap = (f: Frame) => Frame;

export const IDENTITY: FrameMap = (f) => f;

export function groupMap(xfrm: XNode | undefined, outer: FrameMap): FrameMap {
  const g = readXfrm(xfrm);
  const chOff = child(xfrm, 'a:chOff');
  const chExt = child(xfrm, 'a:chExt');
  if (!g) return outer;
  const ox = num(chOff, 'x', g.x)!;
  const oy = num(chOff, 'y', g.y)!;
  const sx = g.cx / Math.max(1, num(chExt, 'cx', g.cx)!);
  const sy = g.cy / Math.max(1, num(chExt, 'cy', g.cy)!);
  const gcx = g.x + g.cx / 2;
  const gcy = g.y + g.cy / 2;
  const a = (g.rot * Math.PI) / 180;
  return (f) => {
    // 先缩放到组合的框里
    let cx = g.x + (f.x + f.cx / 2 - ox) * sx;
    let cy = g.y + (f.y + f.cy / 2 - oy) * sy;
    // 组合的翻转：中心按组合中心对称过去，元素自己也翻
    if (g.flipH) cx = 2 * gcx - cx;
    if (g.flipV) cy = 2 * gcy - cy;
    let rot = g.flipH !== g.flipV ? -f.rot : f.rot;
    if (a) {
      const dx = cx - gcx, dy = cy - gcy;
      cx = gcx + dx * Math.cos(a) - dy * Math.sin(a);
      cy = gcy + dx * Math.sin(a) + dy * Math.cos(a);
      rot += g.rot;
    }
    const w = f.cx * sx, h = f.cy * sy;
    return outer({ x: cx - w / 2, y: cy - h / 2, cx: w, cy: h, rot, flipH: f.flipH !== g.flipH, flipV: f.flipV !== g.flipV });
  };
}
