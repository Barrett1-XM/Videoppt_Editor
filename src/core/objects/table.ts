import type { ColorValue, RichText, TableCell, TableDesign, TableObject, TablePreset } from '../model/types';
import { createId } from '../model/ids';
import { isBlank, richFromPlain } from '../richtext/rich';
import { BOLD_WEIGHT, resolveTextStyle, type ResolvedTextStyle } from './text';

/**
 * 表格的规则：大小限制、样式缺省值、增删行列、粘贴、列宽行高，以及每一格的文字样式和配色。
 * 全部是纯函数；文字有多高要量字，由渲染端量好交给 tableGrid 算出每行每列的位置。
 *
 * 行列号从 0 开始；cells[r][c] 是第 r 行第 c 列。
 */

export const TABLE_MAX_ROWS = 30;
export const TABLE_MAX_COLS = 12;
/** 插入菜单里网格选择器的大小 */
export const TABLE_PICKER_ROWS = 8;
export const TABLE_PICKER_COLS = 10;
/** 最小行高、最大行高（舞台单位） */
export const TABLE_ROW_MIN = 0.12;
export const TABLE_ROW_MAX = 8;
/** 一列最窄占多少（舞台单位）：再窄连一个字都放不下 */
export const TABLE_COL_MIN = 0.2;
/** 新表格的文字大小和行高 */
export const TABLE_TEXT_SIZE = 0.18;
export const TABLE_ROW_HEIGHT = 0.5;

export const TABLE_PRESETS: readonly { id: TablePreset; label: string }[] = [
  { id: 'band', label: '色带' },
  { id: 'clean', label: '简洁' },
  { id: 'grid', label: '网格' },
  { id: 'card', label: '卡片' },
];

export const isTablePreset = (v: unknown): v is TablePreset => TABLE_PRESETS.some((p) => p.id === v);

/** 样式选项的缺省值（等于缺省值的选项不存） */
export const TABLE_DESIGN_DEFAULTS: Required<TableDesign> = {
  preset: 'band', header: true, banded: true, firstCol: false, total: false, color: 'accent',
};

export const resolveTableDesign = (d: TableDesign | undefined): Required<TableDesign> => ({ ...TABLE_DESIGN_DEFAULTS, ...d });

export const tableSize = (o: Pick<TableObject, 'cells' | 'cols'>) => ({ rows: o.cells.length, cols: o.cols.length });

const emptyCell = (): TableCell => ({ text: [{ runs: [] }] });
const round4 = (v: number) => Math.round(v * 10000) / 10000;

/** 把列宽比例调成加起来正好是 1（每列至少占 min） */
export function normalizeFractions(cols: readonly number[], min = 0.01): number[] {
  const safe = cols.map((c) => (Number.isFinite(c) && c > 0 ? c : 0));
  const sum = safe.reduce((a, b) => a + b, 0);
  const even = 1 / Math.max(1, cols.length);
  const scaled = sum > 0 ? safe.map((c) => Math.max(min, c / sum)) : cols.map(() => even);
  const total = scaled.reduce((a, b) => a + b, 0);
  const out = scaled.map((c) => round4(c / total));
  // 舍入误差补到最宽的一列上，保证加起来正好是 1
  const err = round4(1 - out.reduce((a, b) => a + b, 0));
  if (err && out.length) {
    const i = out.indexOf(Math.max(...out));
    out[i] = round4(out[i] + err);
  }
  return out;
}

// ---------- 单元格范围 ----------

export type CellPos = [row: number, col: number];

/** 一块矩形的单元格范围（含两端） */
export interface CellRange {
  r0: number;
  c0: number;
  r1: number;
  c1: number;
}

/** 两个角确定的范围（哪个角在前都可以） */
export const cellRange = (a: CellPos, b: CellPos = a): CellRange => ({
  r0: Math.min(a[0], b[0]), c0: Math.min(a[1], b[1]), r1: Math.max(a[0], b[0]), c1: Math.max(a[1], b[1]),
});

export const sameRange = (a: CellRange, b: CellRange) => a.r0 === b.r0 && a.c0 === b.c0 && a.r1 === b.r1 && a.c1 === b.c1;

export const inRange = (range: CellRange, r: number, c: number) => r >= range.r0 && r <= range.r1 && c >= range.c0 && c <= range.c1;

/** 整个表格 */
export const wholeTable = (o: TableObject): CellRange => ({ r0: 0, c0: 0, r1: o.cells.length - 1, c1: o.cols.length - 1 });

/** 范围夹到表格里面（删了行列以后，旧的范围可能越界） */
export function clampRange(o: TableObject, range: CellRange): CellRange {
  const r = (v: number) => Math.max(0, Math.min(o.cells.length - 1, v));
  const c = (v: number) => Math.max(0, Math.min(o.cols.length - 1, v));
  return { r0: r(range.r0), c0: c(range.c0), r1: r(range.r1), c1: c(range.c1) };
}

/** 范围里的单元格位置（按行） */
export function cellsIn(range: CellRange): CellPos[] {
  const out: CellPos[] = [];
  for (let r = range.r0; r <= range.r1; r++) for (let c = range.c0; c <= range.c1; c++) out.push([r, c]);
  return out;
}

// ---------- 新建、修改 ----------

/** 新表格：rows 行 cols 列，宽 w（舞台单位），列宽平均；第一行是表头 */
export function createTable(rows: number, cols: number, w = Math.min(9.6, 1.6 * cols + 1.6)): TableObject {
  const r = Math.max(1, Math.min(TABLE_MAX_ROWS, Math.round(rows)));
  const c = Math.max(1, Math.min(TABLE_MAX_COLS, Math.round(cols)));
  return {
    id: createId(), kind: 'table', x: 0, y: 0, w,
    cols: normalizeFractions(Array(c).fill(1)),
    rows: Array(r).fill(TABLE_ROW_HEIGHT),
    cells: Array.from({ length: r }, () => Array.from({ length: c }, emptyCell)),
    textStyle: { size: TABLE_TEXT_SIZE },
  };
}

/** 在第 at 行前面插入 count 行（at = 行数时加在最后）。新行的行高、底色跟着相邻的行 */
export function insertRows(o: TableObject, at: number, count = 1): TableObject {
  const n = Math.max(0, Math.min(count, TABLE_MAX_ROWS - o.cells.length));
  if (!n) return o;
  const i = Math.max(0, Math.min(o.cells.length, at));
  const like = o.cells[Math.min(i, o.cells.length - 1)] ?? [];
  const height = o.rows[Math.min(i, o.rows.length - 1)] ?? TABLE_ROW_HEIGHT;
  const newRow = (): TableCell[] => o.cols.map((_, c) => (like[c]?.fill ? { ...emptyCell(), fill: like[c].fill } : emptyCell()));
  return {
    ...o,
    rows: [...o.rows.slice(0, i), ...Array(n).fill(i === 0 ? o.rows[0] ?? height : height), ...o.rows.slice(i)],
    cells: [...o.cells.slice(0, i), ...Array.from({ length: n }, newRow), ...o.cells.slice(i)],
  };
}

/** 删掉第 from～to 行（含两端）。至少留一行 */
export function removeRows(o: TableObject, from: number, to = from): TableObject {
  const lo = Math.max(0, Math.min(from, to)), hi = Math.min(o.cells.length - 1, Math.max(from, to));
  if (hi < lo || hi - lo + 1 >= o.cells.length) return o;
  const keep = (_: unknown, r: number) => r < lo || r > hi;
  return { ...o, rows: o.rows.filter(keep), cells: o.cells.filter(keep) };
}

/**
 * 在第 at 列前面插入 count 列。表格总宽不变，新列和相邻的列一样宽，其他列按比例让出位置
 * （和 PowerPoint 不同：PowerPoint 会把表格撑宽，常常撑出画面）。
 */
export function insertCols(o: TableObject, at: number, count = 1): TableObject {
  const n = Math.max(0, Math.min(count, TABLE_MAX_COLS - o.cols.length));
  if (!n) return o;
  const i = Math.max(0, Math.min(o.cols.length, at));
  const like = o.cols[Math.min(i, o.cols.length - 1)] ?? 1 / o.cols.length;
  const cols = normalizeFractions([...o.cols.slice(0, i), ...Array(n).fill(like), ...o.cols.slice(i)]);
  const cells = o.cells.map((row) => [...row.slice(0, i), ...Array.from({ length: n }, emptyCell), ...row.slice(i)]);
  return { ...o, cols, cells };
}

/** 删掉第 from～to 列（含两端），剩下的列按比例分掉它们的宽度。至少留一列 */
export function removeCols(o: TableObject, from: number, to = from): TableObject {
  const lo = Math.max(0, Math.min(from, to)), hi = Math.min(o.cols.length - 1, Math.max(from, to));
  if (hi < lo || hi - lo + 1 >= o.cols.length) return o;
  const keep = (_: unknown, c: number) => c < lo || c > hi;
  return { ...o, cols: normalizeFractions(o.cols.filter(keep)), cells: o.cells.map((row) => row.filter(keep)) };
}

/** 改范围里每一格（fn 返回原对象表示不变） */
export function mapCells(o: TableObject, range: CellRange, fn: (cell: TableCell, r: number, c: number) => TableCell): TableObject {
  let changed = false;
  const cells = o.cells.map((row, r) => row.map((cell, c) => {
    if (!inRange(range, r, c)) return cell;
    const next = fn(cell, r, c);
    if (next !== cell) changed = true;
    return next;
  }));
  return changed ? { ...o, cells } : o;
}

export function setCellText(o: TableObject, r: number, c: number, text: RichText): TableObject {
  return mapCells(o, cellRange([r, c]), (cell) => ({ ...cell, text }));
}

/** 范围里的格子换底色；fill 为 undefined 时恢复表格样式的底色 */
export function fillCells(o: TableObject, range: CellRange, fill: ColorValue | undefined): TableObject {
  return mapCells(o, range, (cell) => {
    if (cell.fill === fill) return cell;
    const { fill: _old, ...rest } = cell;
    return fill ? { ...rest, fill } : rest;
  });
}

/** 清空范围里的文字（保留格式：清空后再打字还是原来的样子） */
export function clearCells(o: TableObject, range: CellRange): TableObject {
  return mapCells(o, range, (cell) => {
    if (isBlank(cell.text)) return cell;
    const first = cell.text[0];
    return { ...cell, text: [{ ...first, runs: [{ ...first?.runs[0], text: '' }] }] };
  });
}

/** 把复制来的文字拆成表格：行用换行分开，列用 Tab 分开（Excel、WPS 表格、网页表格复制出来都是这样） */
export function parseGrid(text: string): string[][] {
  const lines = text.replace(/\r\n?/g, '\n').replace(/\n$/, '').split('\n');
  return lines.map((line) => line.split('\t'));
}

/** 文字是不是一块表格（至少有一个 Tab），粘进单元格时据此决定是铺开还是当作普通文字 */
export const looksLikeGrid = (text: string) => text.includes('\t');

/**
 * 从第 r 行第 c 列开始把一块文字铺进表格，不够的行列自动加上（不超过上限）。
 * 被覆盖的格子保留第一截文字的格式。
 */
export function pasteGrid(o: TableObject, r: number, c: number, grid: readonly string[][]): TableObject {
  const needRows = r + grid.length - o.cells.length;
  const needCols = c + Math.max(0, ...grid.map((row) => row.length)) - o.cols.length;
  let t = o;
  if (needRows > 0) t = insertRows(t, t.cells.length, needRows);
  if (needCols > 0) t = insertCols(t, t.cols.length, needCols);
  return mapCells(t, wholeTable(t), (cell, rr, cc) => {
    const value = grid[rr - r]?.[cc - c];
    if (value === undefined) return cell;
    const { text: _t, ...format } = cell.text[0]?.runs[0] ?? { text: '' };
    return { ...cell, text: richFromPlain(value.trim(), format) };
  });
}

/** 用一块复制来的表格数据新建表格（从 Excel 复制后直接在画面上粘贴） */
export function tableFromGrid(grid: readonly string[][]): TableObject {
  const rows = Math.min(TABLE_MAX_ROWS, grid.length);
  const cols = Math.min(TABLE_MAX_COLS, Math.max(1, ...grid.map((r) => r.length)));
  return pasteGrid(createTable(rows, cols), 0, 0, grid.slice(0, rows).map((r) => r.slice(0, cols)));
}

/** 表格整理成纯文字（复制到别的软件、Excel 能还原成表格） */
export function tableToText(o: TableObject, range: CellRange = wholeTable(o)): string {
  const rows: string[] = [];
  for (let r = range.r0; r <= range.r1; r++) {
    const cols: string[] = [];
    for (let c = range.c0; c <= range.c1; c++) cols.push(o.cells[r][c].text.map((p) => p.runs.map((x) => x.text).join('')).join(' '));
    rows.push(cols.join('\t'));
  }
  return rows.join('\n');
}

/**
 * 拖第 i 条竖线（第 i-1 列和第 i 列之间）：两列此消彼长，表格总宽不变。
 * delta 是舞台单位，向右为正；两列都不能比 TABLE_COL_MIN 窄。
 */
export function resizeColumn(o: TableObject, i: number, delta: number): TableObject {
  if (i <= 0 || i >= o.cols.length) return o;
  const min = Math.min(TABLE_COL_MIN / o.w, (o.cols[i - 1] + o.cols[i]) / 2);
  const pair = o.cols[i - 1] + o.cols[i];
  const left = Math.max(min, Math.min(pair - min, o.cols[i - 1] + delta / o.w));
  const cols = [...o.cols];
  cols[i - 1] = round4(left);
  cols[i] = round4(pair - left);
  return { ...o, cols: normalizeFractions(cols, 0) };
}

/** 设第 r 行的最小行高 */
export function setRowHeight(o: TableObject, r: number, height: number): TableObject {
  if (r < 0 || r >= o.rows.length) return o;
  const rows = [...o.rows];
  rows[r] = Math.round(Math.max(TABLE_ROW_MIN, Math.min(TABLE_ROW_MAX, height)) * 1000) / 1000;
  return { ...o, rows };
}

/** 所有列一样宽 */
export const distributeColumns = (o: TableObject): TableObject => ({ ...o, cols: normalizeFractions(o.cols.map(() => 1)) });

/** 所有行一样高（取现在最高的最小行高） */
export const distributeRows = (o: TableObject): TableObject => ({ ...o, rows: o.rows.map(() => Math.max(...o.rows)) });

// ---------- 排版和配色 ----------

/** 单元格里文字到格子边的距离（舞台单位），随字号变化 */
export function tablePadding(o: TableObject): { x: number; y: number } {
  const size = resolveTextStyle(o.textStyle, 'cell').size;
  return { x: Math.max(0.06, size * 0.7), y: Math.max(0.04, size * 0.42) };
}

/** 每一列、每一行的边界位置（舞台单位，从表格左上角量起，y 向下）；xs、ys 比列数、行数多一个 */
export interface TableGrid {
  xs: number[];
  ys: number[];
}

/**
 * 表格的网格：列宽按比例，行高取"最小行高"和"这一行最高的那格文字 + 上下留白"里大的那个。
 * contentHeights[r][c] 是那一格文字的高度（渲染端量出来的）。
 */
export function tableGrid(o: TableObject, contentHeights: readonly (readonly number[])[]): TableGrid {
  const pad = tablePadding(o);
  const xs = [0];
  for (const f of o.cols) xs.push(xs[xs.length - 1] + f * o.w);
  xs[xs.length - 1] = o.w;
  const ys = [0];
  o.rows.forEach((min, r) => {
    const content = Math.max(0, ...(contentHeights[r] ?? []));
    ys.push(ys[ys.length - 1] + Math.max(min, content + pad.y * 2));
  });
  return { xs, ys };
}

/** 格子在网格里的矩形（舞台单位，左上角起，y 向下） */
export const cellRect = (grid: TableGrid, r: number, c: number) => ({
  x: grid.xs[c], y: grid.ys[r], w: grid.xs[c + 1] - grid.xs[c], h: grid.ys[r + 1] - grid.ys[r],
});

/** 网格里一点落在哪一格（越界时夹到最近的格子） */
export function cellAt(grid: TableGrid, x: number, y: number): CellPos {
  const find = (edges: number[], v: number) => {
    const n = edges.length - 1;
    for (let i = 0; i < n; i++) if (v < edges[i + 1]) return i;
    return n - 1;
  };
  return [find(grid.ys, y), find(grid.xs, x)];
}

/** CSS 颜色解析成 [r, g, b, a]（0～255、0～1）；认不出时返回 null */
export function parseCss(css: string): [number, number, number, number] | null {
  const hex = css.match(/^#([0-9a-f]{6})$/i);
  if (hex) {
    const n = parseInt(hex[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 1];
  }
  const m = css.match(/^rgba?\(([^)]+)\)$/i);
  if (!m) return null;
  const [r, g, b, a = 1] = m[1].split(',').map((x) => Number(x.trim()));
  return [r, g, b, a].some((v) => !Number.isFinite(v)) ? null : [r, g, b, a];
}

/** 同一个颜色加透明度 */
export function withOpacity(css: string, alpha: number): string {
  const c = parseCss(css);
  return c ? `rgba(${c[0]},${c[1]},${c[2]},${Math.round(c[3] * alpha * 1000) / 1000})` : css;
}

/** sRGB 分量（0～255）换成线性光强（0～1） */
const linear = (v: number) => { const s = v / 255; return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
/** 颜色的线性亮度 */
const luminance = (c: readonly number[]) => 0.2126 * linear(c[0]) + 0.7152 * linear(c[1]) + 0.0722 * linear(c[2]);

/** 放在这个底色上的字用白字还是深色字（按亮度） */
export function readableOn(css: string): string {
  const c = parseCss(css);
  return c && luminance(c) > 0.45 ? '#14161c' : '#ffffff';
}

/**
 * 叠在背景 bg 上看起来像"按 alpha 混合"的半透明色。
 * 画面按线性光强混合颜色（物理上正确，成片也是这样），浅色在深色背景上淡淡叠一层会比设计稿里亮得多
 * （6% 的白看起来像 25%）。这里按背景色把透明度换算回来，让淡底、细线在深色、浅色画面上都和设计的一样淡。
 */
export function tint(css: string, alpha: number, bg: string): string {
  const c = parseCss(css), b = parseCss(bg);
  if (!c || !b) return withOpacity(css, alpha);
  const a = alpha * c[3];
  const target = [0, 1, 2].map((i) => b[i] + (c[i] - b[i]) * a);
  const lc = luminance(c), lb = luminance(b);
  if (Math.abs(lc - lb) < 1e-4) return withOpacity(css, alpha);
  const k = Math.max(0, Math.min(1, (luminance(target) - lb) / (lc - lb)));
  return `rgba(${c[0]},${c[1]},${c[2]},${Math.round(k * 1000) / 1000})`;
}

/** 两个颜色按 k（0 = a，1 = b）混合，结果是 #rrggbb（透明度不管） */
export function mixColor(a: string, b: string, k: number): string {
  const ca = parseCss(a), cb = parseCss(b);
  if (!ca || !cb) return a;
  const hex = (i: number) => Math.round(ca[i] + (cb[i] - ca[i]) * k).toString(16).padStart(2, '0');
  return `#${hex(0)}${hex(1)}${hex(2)}`;
}

/** 表格的配色（CSS 颜色），由样式和画面风格决定。渲染和编辑框都用它，保证看到的一样 */
export interface TablePaint {
  preset: TablePreset;
  /** 表格主色 */
  color: string;
  /** 表头的底色；没有 = 不填 */
  headerFill: string | null;
  /** 表头文字颜色 */
  headerText: ColorValue;
  /** 隔行的底色 */
  bandFill: string;
  /** 卡片样式的底板 */
  cardFill: string | null;
  /** 细线、粗线（强调线）的颜色 */
  rule: string;
  strong: string;
  /** 细线、粗线的宽度（舞台单位） */
  ruleWidth: number;
  strongWidth: number;
  /** 卡片的圆角 */
  radius: number;
}

/**
 * 表格的配色。底色、线条都从文字颜色派生（加透明度），所以深色、浅色画面上都协调：
 * 深色画面上是浅色的淡底，浅色画面上是深色的淡底。
 * resolve 把颜色值（含风格颜色名）换成 CSS 颜色。
 */
export function tablePaint(o: TableObject, resolve: (c: ColorValue) => string): TablePaint {
  const d = resolveTableDesign(o.design);
  const color = resolve(d.color);
  const ink = resolve(resolveTextStyle(o.textStyle, 'cell').color);
  const bg = resolve('background');
  const soft = (css: string, alpha: number) => tint(css, alpha, bg);
  const base = { preset: d.preset, color, ruleWidth: 0.012, strongWidth: 0.03, radius: 0 };
  switch (d.preset) {
    case 'clean':
      return { ...base, headerFill: null, headerText: d.color, bandFill: soft(ink, 0.05), cardFill: null, rule: soft(ink, 0.2), strong: color };
    case 'grid':
      return { ...base, headerFill: soft(color, 0.25), headerText: 'heading', bandFill: soft(ink, 0.06), cardFill: null, rule: soft(ink, 0.32), strong: soft(ink, 0.55) };
    case 'card':
      return { ...base, headerFill: color, headerText: readableOn(color), bandFill: soft(color, 0.1), cardFill: soft(ink, 0.08), rule: soft(ink, 0.14), strong: color, radius: 0.1 };
    default:
      return { ...base, headerFill: color, headerText: readableOn(color), bandFill: soft(ink, 0.08), cardFill: null, rule: soft(ink, 0.18), strong: color };
  }
}

/** 这一格是不是表头、第一列、汇总行 */
export function cellRole(o: TableObject, r: number, c: number) {
  const d = resolveTableDesign(o.design);
  const rows = o.cells.length;
  return {
    header: d.header && r === 0,
    firstCol: d.firstCol && c === 0 && !(d.header && r === 0),
    total: d.total && r === rows - 1 && rows > 1 && !(d.header && r === 0),
  };
}

/** 隔行底色从表头下面开始数（表头不算） */
export function isBandedRow(o: TableObject, r: number): boolean {
  const d = resolveTableDesign(o.design);
  if (!d.banded) return false;
  const first = d.header ? 1 : 0;
  return r >= first && (r - first) % 2 === 1;
}

/**
 * 一格文字的基础样式：表格的文字样式，表头、第一列、汇总行加粗，表头换成表头文字色
 * （不给 paint 时表头不换色，只判断粗细这类和颜色无关的事情时用）。
 */
export function cellTextStyle(o: TableObject, r: number, c: number, paint?: Pick<TablePaint, 'headerText'>): ResolvedTextStyle {
  const s = resolveTextStyle(o.textStyle, 'cell');
  const role = cellRole(o, r, c);
  if (role.header) return { ...s, weight: s.weight ?? BOLD_WEIGHT, color: o.textStyle?.color ?? paint?.headerText ?? s.color };
  if (role.firstCol || role.total) return { ...s, weight: s.weight ?? BOLD_WEIGHT };
  return s;
}

/** 规范化表格的样式选项：不认识的去掉，等于缺省值的不存；全是缺省值时返回 undefined */
export function normalizeTableDesign(raw: unknown, normalizeColor: (v: unknown) => ColorValue | undefined): TableDesign | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const d = TABLE_DESIGN_DEFAULTS;
  const out: TableDesign = {};
  if (isTablePreset(r.preset) && r.preset !== d.preset) out.preset = r.preset;
  for (const k of ['header', 'banded', 'firstCol', 'total'] as const) if (typeof r[k] === 'boolean' && r[k] !== d[k]) out[k] = r[k] as boolean;
  const color = normalizeColor(r.color);
  if (color && color !== d.color) out.color = color;
  return Object.keys(out).length ? out : undefined;
}
