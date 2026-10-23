/**
 * 拖动吸附：元素靠近参考线（画面中线、安全边距、其他元素的边和中心）时自动对齐。
 * 纯几何计算，和单位无关；界面层用 0~1 的画面归一化坐标调用（y 向下）。
 */

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** 可以吸附的竖线（x 坐标）和横线（y 坐标） */
export interface SnapTargets {
  x: number[];
  y: number[];
}

export interface SnapResult {
  /** 为了对齐需要额外移动的量 */
  dx: number;
  dy: number;
  /** 命中的参考线，用于在画面上画出来 */
  guides: SnapTargets;
}

/** 画面安全边距（占宽/高的比例），元素贴边时会吸附到这里 */
export const SAFE_MARGIN = 0.05;

/** 画面自身的参考线：四边的安全边距和中线 */
export const STAGE_TARGETS: SnapTargets = {
  x: [SAFE_MARGIN, 0.5, 1 - SAFE_MARGIN],
  y: [SAFE_MARGIN, 0.5, 1 - SAFE_MARGIN],
};

/** 一个矩形可用于对齐的三条线：起边、中线、止边 */
const edges = (start: number, size: number) => [start, start + size / 2, start + size];

/** 由其他元素的矩形生成参考线，再加上画面自身的参考线 */
export function collectTargets(others: Rect[], base: SnapTargets = STAGE_TARGETS): SnapTargets {
  return {
    x: [...base.x, ...others.flatMap((r) => edges(r.x, r.w))],
    y: [...base.y, ...others.flatMap((r) => edges(r.y, r.h))],
  };
}

/** 在一个轴上找最近的参考线，距离超过 threshold 就不吸附 */
function snapAxis(lines: number[], targets: number[], threshold: number): { delta: number; guides: number[] } {
  let best: number | null = null;
  for (const line of lines) {
    for (const t of targets) {
      const d = t - line;
      if (Math.abs(d) <= threshold && (best === null || Math.abs(d) < Math.abs(best))) best = d;
    }
  }
  if (best === null) return { delta: 0, guides: [] };
  // 对齐之后可能同时贴上好几条线（例如左边和中线），都画出来
  const snapped = lines.map((l) => l + best!);
  const guides = [...new Set(targets.filter((t) => snapped.some((l) => Math.abs(l - t) < 1e-9)))];
  return { delta: best, guides };
}

/**
 * 计算吸附修正。moving 是元素按鼠标位移后的矩形；threshold 按轴给出（两个轴的像素尺度不同）。
 */
export function snapRect(moving: Rect, targets: SnapTargets, threshold: { x: number; y: number }): SnapResult {
  const sx = snapAxis(edges(moving.x, moving.w), targets.x, threshold.x);
  const sy = snapAxis(edges(moving.y, moving.h), targets.y, threshold.y);
  return { dx: sx.delta, dy: sy.delta, guides: { x: sx.guides, y: sy.guides } };
}
