import type { RichText } from '../model/types';

/**
 * 项目符号和编号。
 *
 * 编号的规则和 PowerPoint 一致：同一级、连续的编号段落 1、2、3 往下数；中间夹着的更深一级不打断，
 * 遇到普通段落、更浅一级、或者同一级换成了圆点，就重新从 1 开始。不同级别用不同的样式（1. → a. → i.）。
 */

/** 每一级的圆点 */
const BULLETS = ['•', '◦', '▪', '–', '•'];

const alpha = (n: number) => {
  let s = '';
  for (let k = n; k > 0; k = Math.floor((k - 1) / 26)) s = String.fromCharCode(97 + ((k - 1) % 26)) + s;
  return s;
};

const ROMAN: [number, string][] = [[1000, 'm'], [900, 'cm'], [500, 'd'], [400, 'cd'], [100, 'c'], [90, 'xc'], [50, 'l'], [40, 'xl'], [10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i']];
const roman = (n: number) => {
  let s = '';
  let k = n;
  for (const [v, r] of ROMAN) while (k >= v) { s += r; k -= v; }
  return s;
};

/** 第 level 级的第 n 个编号怎么写 */
export function numberLabel(n: number, level: number): string {
  switch (level % 3) {
    case 1: return `${alpha(n)}.`;
    case 2: return `${roman(n)}.`;
    default: return `${n}.`;
  }
}

/** 每一段前面的符号（没有项目符号的段落是 null） */
export function listMarkers(rt: RichText): (string | null)[] {
  return rt.map((p, i) => {
    if (!p.list) return null;
    const level = p.level ?? 0;
    if (p.list === 'bullet') return BULLETS[level % BULLETS.length];
    let n = 1;
    for (let j = i - 1; j >= 0; j--) {
      const q = rt[j];
      const ql = q.level ?? 0;
      if (!q.list || ql < level) break;
      if (ql > level) continue;
      if (q.list !== 'number') break;
      n++;
    }
    return numberLabel(n, level);
  });
}

/** 每一级缩进多宽，以这一段的字号为单位（画面渲染和画面上打字的输入框用同一个数） */
export const LIST_INDENT_EM = 1.5;
/** 项目符号占多宽（包括符号到文字的距离），以这一段的字号为单位 */
export const MARKER_EM = 1.4;
