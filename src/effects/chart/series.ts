/**
 * 图表数据：用户在两个文本框里分别填名称和数值（逗号、顿号或空格分隔）。
 * 纯函数，不依赖 Three.js，方便测试。
 */

export const MAX_POINTS = 6;

export interface DataPoint {
  label: string;
  value: number;
}

const split = (s: string) => s.split(/[,，、;；\s]+/).map((x) => x.trim()).filter(Boolean);

/** 解析成数据点：以数值个数为准（最多 6 个），缺的名称补空；非数字和负数按 0 处理 */
export function parseSeries(labels: string, values: string): DataPoint[] {
  const ls = split(labels);
  return split(values)
    .slice(0, MAX_POINTS)
    .map((v, i) => {
      const n = Number(v.replace(/[^\d.\-]/g, ''));
      return { label: ls[i] ?? '', value: Number.isFinite(n) && n > 0 ? n : 0 };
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
