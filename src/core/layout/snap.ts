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
  /** 命中的等距：这些间距一样大，在画面上标出来 */
  spacing: SpacingHint[];
}

/** 一组一样大的间距。axis = 'x' 时间距是横向的，每段是 [起, 止] 的 x，画在 at（y）这条横线上 */
export interface SpacingHint {
  axis: 'x' | 'y';
  gaps: { from: number; to: number; at: number }[];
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
 * 给出 others（其他东西的矩形）时，还会吸附到"等距"：和同一行（列）里已有的间距一样大，
 * 或者正好在左右（上下）两个东西的正中间。参考线和等距哪个更近用哪个。
 */
export function snapRect(moving: Rect, targets: SnapTargets, threshold: { x: number; y: number }, others: readonly Rect[] = []): SnapResult {
  const sx = snapAxis(edges(moving.x, moving.w), targets.x, threshold.x);
  const sy = snapAxis(edges(moving.y, moving.h), targets.y, threshold.y);
  const gx = spacingAxis(moving, others, 'x', threshold.x);
  const gy = spacingAxis(moving, others, 'y', threshold.y);
  const useGx = !!gx && (!sx.guides.length || Math.abs(gx.delta) < Math.abs(sx.delta));
  const useGy = !!gy && (!sy.guides.length || Math.abs(gy.delta) < Math.abs(sy.delta));
  return {
    dx: useGx ? gx!.delta : sx.delta,
    dy: useGy ? gy!.delta : sy.delta,
    guides: { x: useGx ? [] : sx.guides, y: useGy ? [] : sy.guides },
    spacing: [...(useGx ? [gx!.hint] : []), ...(useGy ? [gy!.hint] : [])],
  };
}

/** 一个轴上的读法：axis = 'x' 时主方向是横向，"同一行"看竖直方向有没有重叠 */
function axisOf(r: Rect, axis: 'x' | 'y') {
  return axis === 'x'
    ? { start: r.x, size: r.w, crossStart: r.y, crossSize: r.h }
    : { start: r.y, size: r.h, crossStart: r.x, crossSize: r.w };
}

/**
 * 等距吸附（一个轴）：同一行里，左右邻居之间已有的间距、或者左右两个邻居的正中间。
 * 返回需要移动的量和要标出来的间距；离得都不够近时返回 null。
 */
function spacingAxis(moving: Rect, others: readonly Rect[], axis: 'x' | 'y', threshold: number): { delta: number; hint: SpacingHint } | null {
  const m = axisOf(moving, axis);
  const row = others
    .map((r) => axisOf(r, axis))
    .filter((r) => r.crossStart < m.crossStart + m.crossSize && r.crossStart + r.crossSize > m.crossStart)
    .sort((a, b) => a.start - b.start);
  if (!row.length) return null;
  const end = (r: { start: number; size: number }) => r.start + r.size;
  const center = m.start + m.size / 2;
  const before = row.filter((r) => end(r) <= center).sort((a, b) => end(b) - end(a))[0];
  const after = row.filter((r) => r.start >= center).sort((a, b) => a.start - b.start)[0];
  // 这一行里两两相邻、不重叠的东西之间的间距
  const pairs: { a: typeof row[number]; b: typeof row[number]; gap: number }[] = [];
  for (let i = 0; i + 1 < row.length; i++) {
    const gap = row[i + 1].start - end(row[i]);
    if (gap > 0) pairs.push({ a: row[i], b: row[i + 1], gap });
  }
  const cross = (r: { crossStart: number; crossSize: number }) => r.crossStart + r.crossSize / 2;
  const at = cross(m);
  type Candidate = { start: number; gaps: SpacingHint['gaps'] };
  const candidates: Candidate[] = [];
  for (const p of pairs) {
    const known = { from: end(p.a), to: p.b.start, at: cross(p.a) / 2 + cross(p.b) / 2 };
    if (before) candidates.push({ start: end(before) + p.gap, gaps: [known, { from: end(before), to: end(before) + p.gap, at }] });
    if (after) candidates.push({ start: after.start - p.gap - m.size, gaps: [known, { from: after.start - p.gap, to: after.start, at }] });
  }
  if (before && after && after.start - end(before) > m.size) {
    const gap = (after.start - end(before) - m.size) / 2;
    const start = end(before) + gap;
    candidates.push({ start, gaps: [{ from: end(before), to: start, at }, { from: start + m.size, to: after.start, at }] });
  }
  let best: Candidate | null = null;
  for (const c of candidates) {
    const d = c.start - m.start;
    if (Math.abs(d) <= threshold && (!best || Math.abs(d) < Math.abs(best.start - m.start))) best = c;
  }
  return best ? { delta: best.start - m.start, hint: { axis, gaps: best.gaps } } : null;
}
