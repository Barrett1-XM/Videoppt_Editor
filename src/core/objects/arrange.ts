import type { Rect } from '../layout/snap';

/**
 * 对齐和分布：输入每个东西在画面上的包围矩形，输出每个东西需要移动多少。纯几何，和单位无关；
 * 界面用 0～1 的画面坐标调用（y 向下），再把位移换算成舞台位移（镜头倾斜时也准确）。
 * 效果元素和自由元素都能一起对齐，因为这里只看矩形。
 */

export type AlignMode = 'left' | 'hcenter' | 'right' | 'top' | 'vcenter' | 'bottom';
export type DistributeAxis = 'horizontal' | 'vertical';

export const ALIGN_MODES: readonly { id: AlignMode; label: string }[] = [
  { id: 'left', label: '左对齐' },
  { id: 'hcenter', label: '水平居中' },
  { id: 'right', label: '右对齐' },
  { id: 'top', label: '顶端对齐' },
  { id: 'vcenter', label: '垂直居中' },
  { id: 'bottom', label: '底端对齐' },
];

/** 整个画面（只选了一个东西时，相对画面对齐） */
export const PAGE_RECT: Rect = { x: 0, y: 0, w: 1, h: 1 };

export function unionRect(rects: readonly Rect[]): Rect {
  const x0 = Math.min(...rects.map((r) => r.x)), y0 = Math.min(...rects.map((r) => r.y));
  const x1 = Math.max(...rects.map((r) => r.x + r.w)), y1 = Math.max(...rects.map((r) => r.y + r.h));
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/**
 * 对齐。只有一个东西时相对画面对齐（和 PowerPoint 一样）；多个时相对它们共同的包围框。
 * 返回和 rects 一一对应的位移 [dx, dy]。
 */
export function alignRects(rects: readonly Rect[], mode: AlignMode): [number, number][] {
  if (!rects.length) return [];
  const f = rects.length === 1 ? PAGE_RECT : unionRect(rects);
  return rects.map((r) => {
    switch (mode) {
      case 'left': return [f.x - r.x, 0];
      case 'hcenter': return [f.x + f.w / 2 - (r.x + r.w / 2), 0];
      case 'right': return [f.x + f.w - (r.x + r.w), 0];
      case 'top': return [0, f.y - r.y];
      case 'vcenter': return [0, f.y + f.h / 2 - (r.y + r.h / 2)];
      case 'bottom': return [0, f.y + f.h - (r.y + r.h)];
    }
  });
}

/**
 * 等距分布：最外侧两个不动，中间的东西移动到相邻间距相等（按边缘间距算，大小不同的东西也均匀）。
 * 少于 3 个时不需要移动。返回和 rects 一一对应的位移。
 */
export function distributeRects(rects: readonly Rect[], axis: DistributeAxis): [number, number][] {
  const out: [number, number][] = rects.map(() => [0, 0]);
  if (rects.length < 3) return out;
  const pos = (r: Rect) => (axis === 'horizontal' ? r.x : r.y);
  const size = (r: Rect) => (axis === 'horizontal' ? r.w : r.h);
  const order = rects.map((r, i) => ({ r, i })).sort((a, b) => pos(a.r) + size(a.r) / 2 - (pos(b.r) + size(b.r) / 2));
  const first = order[0].r, last = order[order.length - 1].r;
  const span = pos(last) + size(last) - pos(first);
  const gap = (span - order.reduce((n, o) => n + size(o.r), 0)) / (order.length - 1);
  let at = pos(first);
  for (const { r, i } of order) {
    const d = at - pos(r);
    out[i] = axis === 'horizontal' ? [d, 0] : [0, d];
    at += size(r) + gap;
  }
  return out;
}
