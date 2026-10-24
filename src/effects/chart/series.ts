import type { PropItem } from '../../core/model/types';

/** 图表数据的纯函数，不依赖 Three.js，方便测试。 */

export interface DataPoint {
  label: string;
  value: number;
}

/** 列表里的每一条 → 数据点；非数字和负数按 0 处理 */
export function seriesOf(items: PropItem[]): DataPoint[] {
  return items.map((it) => {
    const n = Number(it.value);
    return { label: String(it.label ?? ''), value: Number.isFinite(n) && n > 0 ? n : 0 };
  });
}

/** 环形图每一段的起止角度占比（0～1），全为 0 时平分 */
export function ringShares(points: DataPoint[]): { start: number; share: number }[] {
  const total = points.reduce((n, p) => n + p.value, 0);
  let acc = 0;
  return points.map((p) => {
    const share = total > 0 ? p.value / total : 1 / points.length;
    const r = { start: acc, share };
    acc += share;
    return r;
  });
}
