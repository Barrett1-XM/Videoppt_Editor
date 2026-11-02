import type { ChartData, ChartObject, ChartOptions, ChartSeries, ChartType, ColorValue } from '../model/types';
import { createId } from '../model/ids';

/**
 * 图表的规则：种类、数据的范围和规范化、缺省选项、配色、刻度，以及柱子、折线点、扇形的几何。
 * 全部是纯函数：渲染端（engine/objects/chart.ts）量好文字、定好绘图区以后，用这里算出每样东西画在哪，
 * 所以"数据 → 图形"的规则可以单独测试，编辑器里的预览和成片也一定一致。
 *
 * 绘图区的坐标和画布一样：原点在左上角，y 向下，单位随调用方（舞台单位或像素都可以）。
 */

export const CHART_TYPES: readonly { id: ChartType; label: string }[] = [
  { id: 'column', label: '柱状图' },
  { id: 'bar', label: '条形图' },
  { id: 'line', label: '折线图' },
  { id: 'area', label: '面积图' },
  { id: 'pie', label: '饼图' },
  { id: 'donut', label: '环形图' },
];

export const isChartType = (v: unknown): v is ChartType => CHART_TYPES.some((t) => t.id === v);
/** 有坐标轴的图（柱状、条形、折线、面积）；饼图、环形图没有 */
export const isCartesian = (t: ChartType) => t !== 'pie' && t !== 'donut';
/** 可以堆叠的图 */
export const canStack = (t: ChartType) => t === 'column' || t === 'bar' || t === 'area';

export const CHART_MAX_SERIES = 8;
export const CHART_MAX_CATEGORIES = 24;
export const CHART_NAME_MAX = 30;
export const CHART_UNIT_MAX = 8;
export const CHART_TITLE_MAX = 60;
/** 图表文字的缺省字高、范围（舞台单位） */
export const CHART_TEXT_SIZE = 0.16;
export const CHART_TEXT_MIN = 0.06;
export const CHART_TEXT_MAX = 0.6;
/** 数据"长出来"要多久（秒） */
export const CHART_GROW_SECONDS = 1.2;

/** 开关类的选项 */
export type ChartFlag = 'legend' | 'labels' | 'grid' | 'stacked' | 'smooth' | 'grow';

export const CHART_FLAGS: readonly ChartFlag[] = ['legend', 'labels', 'grid', 'stacked', 'smooth', 'grow'];

/** 选项的缺省值。数据标签：饼图、环形图缺省显示，其他缺省不显示 */
export function chartDefaults(type: ChartType): Required<Pick<ChartOptions, ChartFlag>> {
  return { legend: true, labels: !isCartesian(type), grid: true, stacked: false, smooth: false, grow: true };
}

export const resolveChartOptions = (o: Pick<ChartObject, 'chart' | 'options'>): Required<Pick<ChartOptions, ChartFlag>> & ChartOptions =>
  ({ ...chartDefaults(o.chart), ...o.options });

// ---------- 新建 ----------

/** 新建图表时的示例数据：看起来像一份真实的商业计划书，用户直接改数字就行 */
function sampleData(type: ChartType): ChartData {
  if (!isCartesian(type)) {
    return { categories: ['线上直营', '渠道分销', '企业客户', '其他'], series: [{ name: '收入占比', values: [46, 27, 19, 8] }] };
  }
  return {
    categories: ['2023', '2024', '2025E', '2026E'],
    series: [
      { name: '营业收入', values: [120, 260, 540, 980] },
      { name: '毛利', values: [46, 109, 254, 480] },
    ],
  };
}

export function createChart(type: ChartType = 'column'): ChartObject {
  const pie = !isCartesian(type);
  const o: ChartObject = { id: createId(), kind: 'chart', x: 0, y: 0, w: pie ? 6 : 7, h: pie ? 3.6 : 4, chart: type, data: sampleData(type) };
  if (pie) o.options = { unit: '%' };
  return o;
}

// ---------- 规范化 ----------

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const clip = (s: unknown, max: number) => (typeof s === 'string' ? Array.from(s.trim()).slice(0, max).join('') : '');

/** 规范化数据：分类、系列都至少有一个、不超过上限；每个系列的值和分类一样多（少了补空，多了去掉） */
export function normalizeChartData(raw: unknown, normalizeColor: (v: unknown) => ColorValue | undefined): ChartData | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  if (!Array.isArray(r.categories) || !Array.isArray(r.series)) return undefined;
  const categories = r.categories.slice(0, CHART_MAX_CATEGORIES).map((c) => clip(typeof c === 'number' ? String(c) : c, CHART_NAME_MAX));
  if (!categories.length) return undefined;
  const series: ChartSeries[] = [];
  for (const item of r.series.slice(0, CHART_MAX_SERIES)) {
    if (!item || typeof item !== 'object') continue;
    const s = item as Record<string, unknown>;
    const values = Array.isArray(s.values) ? s.values : [];
    const out: ChartSeries = {
      name: clip(s.name, CHART_NAME_MAX),
      values: categories.map((_, i) => (finite(values[i]) ? Math.round((values[i] as number) * 1e6) / 1e6 : null)),
    };
    const color = normalizeColor(s.color);
    if (color) out.color = color;
    series.push(out);
  }
  return series.length ? { categories, series } : undefined;
}

/** 规范化选项：等于缺省值的不存；一个都不剩时返回 undefined */
export function normalizeChartOptions(raw: unknown, type: ChartType): ChartOptions | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const d = chartDefaults(type);
  const out: ChartOptions = {};
  const title = clip(r.title, CHART_TITLE_MAX);
  if (title) out.title = title;
  const unit = clip(r.unit, CHART_UNIT_MAX);
  if (unit) out.unit = unit;
  for (const k of CHART_FLAGS) {
    if (typeof r[k] === 'boolean' && r[k] !== d[k]) out[k] = r[k] as boolean;
  }
  return Object.keys(out).length ? out : undefined;
}

// ---------- 数据表格（编辑数据、从 Excel 粘贴） ----------

/**
 * 数据摆成表格：第一行是系列名（左上角空着），第一列是分类，其余是数值。
 * 和 Excel 里画图的数据区域一样，所以可以整块复制粘贴。
 */
export function chartToGrid(data: ChartData): string[][] {
  return [
    ['', ...data.series.map((s) => s.name)],
    ...data.categories.map((c, i) => [c, ...data.series.map((s) => (s.values[i] === null ? '' : String(s.values[i])))]),
  ];
}

/** 表格里的一格换成数值：去掉千分位逗号、货币符号、百分号、空格；不是数时返回 null */
export function parseChartNumber(text: string): number | null {
  const t = text.replace(/[,，\s¥$￥€%％]/g, '');
  if (!t || !/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(t)) return null;
  const v = Number(t);
  return Number.isFinite(v) ? v : null;
}

/**
 * 表格换回数据（chartToGrid 的反向）。系列的颜色按位置沿用 prev 的。
 * 只有一列时整列当作数值（没有分类名），只有一行时当作分类名。
 */
export function chartFromGrid(grid: readonly (readonly string[])[], prev?: ChartData): ChartData | undefined {
  const rows = grid.filter((r) => r.some((c) => c.trim()));
  if (rows.length < 2) return undefined;
  const width = Math.max(...rows.map((r) => r.length));
  const head = rows[0];
  const body = rows.slice(1, CHART_MAX_CATEGORIES + 1);
  const series: ChartSeries[] = [];
  for (let c = 1; c < Math.min(width, CHART_MAX_SERIES + 1); c++) {
    const s: ChartSeries = { name: (head[c] ?? '').trim() || `系列 ${c}`, values: body.map((r) => parseChartNumber(r[c] ?? '')) };
    const color = prev?.series[c - 1]?.color;
    if (color) s.color = color;
    series.push(s);
  }
  if (!series.length) return undefined;
  return { categories: body.map((r, i) => (r[0] ?? '').trim() || String(i + 1)), series };
}

// ---------- 配色 ----------

/** 主题色之后依次使用的颜色：彼此区分得开，深色、浅色画面上都清楚 */
export const CHART_PALETTE: readonly string[] = ['#2bb5a8', '#f2a93b', '#e8667a', '#8f6cf0', '#5fb95a', '#3b9ae8', '#d4789f', '#8a96a8'];

function hueOf(css: string): number | null {
  const m = css.match(/^#([0-9a-f]{6})$/i);
  if (!m) return null;
  const n = parseInt(m[1], 16);
  const r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  if (d < 0.08) return null; // 灰色没有色相
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return (h * 60 + 360) % 360;
}

/**
 * 第 0、1、2…… 个颜色：第一个是主题色，之后按调色板，跳过和主题色太像的（色相差 30° 以内）。
 * accent 是主题色的实际值（CSS）。
 */
export function paletteColor(index: number, accent: string): string {
  if (index === 0) return accent;
  const ha = hueOf(accent);
  const list = CHART_PALETTE.filter((c) => {
    const h = hueOf(c);
    if (ha === null || h === null) return true;
    const diff = Math.abs(h - ha);
    return Math.min(diff, 360 - diff) > 30;
  });
  return list[(index - 1) % list.length];
}

/** 每个系列的颜色（CSS）：自己设了的用自己的，否则按调色板。饼图按分类上色，见 sliceColors */
export function seriesColors(o: Pick<ChartObject, 'data'>, resolve: (c: ColorValue) => string): string[] {
  const accent = resolve('accent');
  return o.data.series.map((s, i) => (s.color ? resolve(s.color) : paletteColor(i, accent)));
}

/** 饼图每一块的颜色（CSS），按分类的顺序 */
export const sliceColors = (o: Pick<ChartObject, 'data'>, resolve: (c: ColorValue) => string) =>
  o.data.categories.map((_, i) => paletteColor(i, resolve('accent')));

// ---------- 刻度和数值 ----------

export interface ValueScale {
  min: number;
  max: number;
  /** 刻度值（从小到大），包含两端 */
  ticks: number[];
}

/** 好读的刻度：步长取 1、2、2.5、5 乘 10 的幂，刻度不超过 maxTicks + 1 个，一定包含 0 */
export function niceScale(lo: number, hi: number, maxTicks = 5): ValueScale {
  let a = Math.min(lo, 0), b = Math.max(hi, 0);
  if (a === b) b = a + 1;
  const raw = (b - a) / Math.max(1, maxTicks);
  const pow = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * pow).find((s) => s >= raw - 1e-12) ?? 10 * pow;
  a = Math.floor(a / step + 1e-9) * step;
  b = Math.ceil(b / step - 1e-9) * step;
  const ticks: number[] = [];
  for (let v = a; v <= b + step * 1e-6; v += step) ticks.push(Math.round(v / step) * step);
  return { min: a, max: b, ticks: ticks.map((t) => Math.round(t * 1e9) / 1e9) };
}

/** 数值轴要覆盖的范围：堆叠时是每个分类正值、负值各自的和 */
export function valueExtent(o: Pick<ChartObject, 'data' | 'chart' | 'options'>): [number, number] {
  const stacked = resolveChartOptions(o).stacked && canStack(o.chart);
  let lo = 0, hi = 0;
  o.data.categories.forEach((_, i) => {
    let pos = 0, neg = 0;
    for (const s of o.data.series) {
      const v = s.values[i];
      if (v === null) continue;
      if (stacked) { if (v >= 0) pos += v; else neg += v; }
      else { lo = Math.min(lo, v); hi = Math.max(hi, v); }
    }
    if (stacked) { lo = Math.min(lo, neg); hi = Math.max(hi, pos); }
  });
  return [lo, hi];
}

/** 数据里最多几位小数（最多 2 位），数值标签、刻度按它显示 */
export function decimalsOf(data: ChartData): number {
  let d = 0;
  for (const s of data.series) for (const v of s.values) {
    if (v === null || Number.isInteger(v)) continue;
    const frac = String(v).split('.')[1] ?? '';
    d = Math.max(d, Math.min(2, frac.length));
  }
  return d;
}

/** 数值显示成文字：千分位、固定小数位、单位 */
export function formatChartValue(v: number, decimals: number, unit = ''): string {
  const text = v.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  return text + unit;
}

// ---------- 几何 ----------

export interface PlotRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** 一根柱子（条形）：矩形，和它的数据 */
export interface BarShape extends PlotRect {
  series: number;
  category: number;
  value: number;
  /** 朝哪边长：up / down（柱状图正负值）、right / left（条形图） */
  dir: 'up' | 'down' | 'right' | 'left';
}

/** 一个分类占的宽度里，柱子组占多少（其余是两组之间的空隙） */
const GROUP_FILL = 0.68;
/** 同一组里柱子之间的空隙（占柱宽的比例） */
const BAR_GAP = 0.14;

/** 数值在绘图区里的位置（柱状图、折线图是 y，条形图是 x） */
export function valuePosition(o: Pick<ChartObject, 'chart'>, plot: PlotRect, scale: ValueScale, v: number): number {
  const k = (v - scale.min) / (scale.max - scale.min || 1);
  return o.chart === 'bar' ? plot.x + plot.w * k : plot.y + plot.h * (1 - k);
}

/** 第 i 个分类的中心（柱状、折线、面积是 x；条形图是 y，从上往下） */
export function categoryCenter(o: Pick<ChartObject, 'chart' | 'data'>, plot: PlotRect, i: number): number {
  const n = Math.max(1, o.data.categories.length);
  return o.chart === 'bar' ? plot.y + (plot.h * (i + 0.5)) / n : plot.x + (plot.w * (i + 0.5)) / n;
}

/**
 * 柱状图、条形图的每根柱子。p 是"长出来"的进度（0～1），柱子从 0 的位置长到数值的位置。
 * 堆叠时同一分类的柱子接着往上（负值往下）摞。
 */
export function barShapes(o: Pick<ChartObject, 'chart' | 'data' | 'options'>, plot: PlotRect, scale: ValueScale, p = 1): BarShape[] {
  const horizontal = o.chart === 'bar';
  const stacked = resolveChartOptions(o).stacked;
  const n = Math.max(1, o.data.categories.length);
  const band = (horizontal ? plot.h : plot.w) / n;
  const group = band * GROUP_FILL;
  const count = stacked ? 1 : o.data.series.length;
  const thick = group / (count + (count - 1) * BAR_GAP);
  const out: BarShape[] = [];
  o.data.categories.forEach((_, i) => {
    const groupStart = categoryCenter(o, plot, i) - group / 2;
    let pos = 0, neg = 0;
    o.data.series.forEach((s, si) => {
      const raw = s.values[i];
      if (raw === null) return;
      const v = raw * p;
      const from = stacked ? (v >= 0 ? pos : neg) : 0;
      const to = from + v;
      if (stacked) { if (v >= 0) pos = to; else neg = to; }
      const a = valuePosition(o, plot, scale, from), b = valuePosition(o, plot, scale, to);
      const across = groupStart + (stacked ? 0 : si * thick * (1 + BAR_GAP));
      const lo = Math.min(a, b), len = Math.abs(b - a);
      const dir = horizontal ? (raw >= 0 ? 'right' : 'left') : raw >= 0 ? 'up' : 'down';
      out.push(horizontal
        ? { x: lo, y: across, w: len, h: thick, series: si, category: i, value: raw, dir }
        : { x: across, y: lo, w: thick, h: len, series: si, category: i, value: raw, dir });
    });
  });
  return out;
}

export interface LinePoint {
  x: number;
  y: number;
  value: number;
  category: number;
}

/**
 * 折线图、面积图每个系列的点（没有数据的分类是 null，线在那里断开）。
 * 堆叠的面积图按顺序摞起来；base 是每个点下面那条线（面积填充的下边）。
 */
export function lineSeries(o: Pick<ChartObject, 'chart' | 'data' | 'options'>, plot: PlotRect, scale: ValueScale): { points: (LinePoint | null)[]; base: number[] }[] {
  const stacked = resolveChartOptions(o).stacked && o.chart === 'area';
  const acc = o.data.categories.map(() => 0);
  const zero = valuePosition(o, plot, scale, 0);
  return o.data.series.map((s) => {
    const base = acc.map((v) => (stacked ? valuePosition(o, plot, scale, v) : zero));
    const points = s.values.map((raw, i) => {
      if (raw === null) return null;
      const v = stacked ? acc[i] + raw : raw;
      if (stacked) acc[i] = v;
      return { x: categoryCenter(o, plot, i), y: valuePosition(o, plot, scale, v), value: raw, category: i };
    });
    return { points, base };
  });
}

export interface PieSlice {
  category: number;
  value: number;
  /** 占总数的比例 */
  fraction: number;
  /** 起止角（弧度，从正上方开始顺时针，画布坐标） */
  start: number;
  end: number;
}

/**
 * 饼图每一块（用第一个系列的数据，负数和空值不算）。p 是"转出来"的进度：整个饼从正上方顺时针展开。
 */
export function pieSlices(o: Pick<ChartObject, 'data'>, p = 1): PieSlice[] {
  const values = (o.data.series[0]?.values ?? []).map((v) => (v !== null && v > 0 ? v : 0));
  const total = values.reduce((a, b) => a + b, 0);
  if (total <= 0) return [];
  let angle = -Math.PI / 2;
  const sweep = Math.PI * 2 * p;
  return values.flatMap((v, i) => {
    if (v <= 0) return [];
    const start = angle;
    angle += (v / total) * sweep;
    return [{ category: i, value: v, fraction: v / total, start, end: angle }];
  });
}

/** 平滑曲线的控制点（单调三次插值，不会冲过数据点，和常见图表库的"平滑"一致） */
export function smoothControls(pts: readonly { x: number; y: number }[]): { c1: [number, number]; c2: [number, number] }[] {
  const n = pts.length;
  if (n < 2) return [];
  const dx = pts.slice(1).map((p, i) => p.x - pts[i].x);
  const slope = pts.slice(1).map((p, i) => (p.y - pts[i].y) / (dx[i] || 1));
  const m = pts.map((_, i) => {
    if (i === 0) return slope[0];
    if (i === n - 1) return slope[n - 2];
    return slope[i - 1] * slope[i] <= 0 ? 0 : (slope[i - 1] + slope[i]) / 2;
  });
  return dx.map((d, i) => ({
    c1: [pts[i].x + d / 3, pts[i].y + (m[i] * d) / 3],
    c2: [pts[i + 1].x - d / 3, pts[i + 1].y - (m[i + 1] * d) / 3],
  }));
}

/** 图表的名字（图层列表里显示） */
export function chartLabel(o: Pick<ChartObject, 'chart' | 'options'>): string {
  const type = CHART_TYPES.find((t) => t.id === o.chart)?.label ?? '图表';
  return o.options?.title ? `${type}：${o.options.title}` : type;
}
