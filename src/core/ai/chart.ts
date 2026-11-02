import type { ChartData, ChartType } from '../model/types';
import { CHART_MAX_CATEGORIES, CHART_UNIT_MAX, CHART_TITLE_MAX, chartFromGrid, isChartType, normalizeChartData, parseChartNumber } from '../objects/chart';
import { extractJson, isRecord, str } from './json';
import { AiOutputError, type AiPrompt } from './types';

/**
 * 数字变图表：一段带数字的文字 → 图表。分两步：
 * 1. 先用规则识别（不用 AI、不联网、瞬间出结果）：Excel 粘贴的表格，或"2023 年营收 120 万，2024 年 260 万"这样的句子；
 * 2. 规则认不出来时（数字散在长段落里、有多个指标），再请 AI 整理成数据。
 * 两条路的结果一样是 ChartDraft，图表类型按数据的样子推荐，用户还能再改。
 */

export interface ChartDraft {
  title: string;
  chart: ChartType;
  unit: string;
  data: ChartData;
}

export const CHART_TEXT_MAX = 3000;

// ---------- 规则识别 ----------

/** 数字后面常见的单位（按长度从长到短匹配） */
const UNITS = ['万元', '亿元', '万人', '万台', '万件', '百万', '千万', '小时', '分钟', '公里', '%', '％', '万', '亿', '元', '人', '台', '件', '个', '家', '次', '倍', '天', '年', '分', 'kg', 'km', 'h', 'K', 'M', 'B'];
/** 标签和数字之间常见的连接词 */
const LINKERS = /(为|是|达到|达|约|共|有|了|实现|增长到|增至|突破|超过|：|:|\s)+$/;

interface Pair { label: string; value: number; unit: string }

/** 一个片段里最后一个数字和它前面的文字 */
function pairOf(segment: string): Pair | null {
  const re = /[-+]?\d[\d,]*(?:\.\d+)?/g;
  let m: RegExpExecArray | null;
  let last: RegExpExecArray | null = null;
  while ((m = re.exec(segment))) last = m;
  if (!last) return null;
  const value = parseChartNumber(last[0]);
  if (value === null) return null;
  const after = segment.slice(last.index + last[0].length).trim();
  const unit = UNITS.find((u) => after.startsWith(u)) ?? '';
  const label = segment.slice(0, last.index).replace(LINKERS, '').trim();
  return { label, value, unit: unit === '％' ? '%' : unit };
}

/** 切口两边都是数字或字母时不能切（"2022" 不能切成 "202" 和 "2"） */
const WORDY = /[\dA-Za-z]/;
/** 紧跟在数字后面的时间单位，和数字是一体的（"2022年" 不能切成 "2022" 和 "年营收"） */
const TIME_UNIT = /[年月日周季度号期]/;
const canCut = (before: string | undefined, after: string | undefined) =>
  !(before && after && ((WORDY.test(before) && WORDY.test(after)) || (/\d/.test(before) && TIME_UNIT.test(after))));

/** 去掉所有标签共有的前缀和后缀（"2023年营收"、"2024年营收" → "2023年"、"2024年"，指标名"营收"当系列名） */
function stripCommon(labels: string[]): { labels: string[]; name: string } {
  if (labels.length < 2) return { labels, name: '' };
  const chars = labels.map((l) => Array.from(l));
  let pre = 0;
  while (chars.every((c) => pre < c.length - 1 && c[pre] === chars[0][pre])) pre++;
  while (pre > 0 && !chars.every((c) => canCut(c[pre - 1], c[pre]))) pre--;
  let suf = 0;
  while (chars.every((c) => suf < c.length - pre - 1 && c[c.length - 1 - suf] === chars[0][chars[0].length - 1 - suf])) suf++;
  while (suf > 0 && !chars.every((c) => canCut(c[c.length - 1 - suf], c[c.length - suf]))) suf--;
  const name = (chars[0].slice(chars[0].length - suf).join('') || chars[0].slice(0, pre).join('')).replace(/^[\s的]+|[\s的]+$/g, '');
  return { labels: chars.map((c) => c.slice(pre, c.length - suf).join('').trim()), name };
}

/** 像 Excel 粘贴来的表格：至少两行，每行用 Tab（或逗号）分成同样多的格子 */
function gridOf(text: string): string[][] | null {
  const rows = text.split(/\r?\n/).map((r) => r.replace(/^ +|\s+$/g, '')).filter((r) => r.trim());
  if (rows.length < 2) return null;
  for (const sep of [/\t/, /\s*[,，]\s*/]) {
    const cells = rows.map((r) => r.split(sep));
    const width = cells[0].length;
    if (width >= 2 && cells.every((c) => c.length === width)) return cells;
  }
  return null;
}

/** 规则识别。认不出两个以上的数时返回 undefined */
export function chartFromText(text: string): ChartDraft | undefined {
  // 只去掉首尾的空行：表格第一行开头的 Tab（左上角的空格子）要留着
  const clean = Array.from(text.replace(/^\s*\n|\s+$/g, '')).slice(0, CHART_TEXT_MAX).join('');
  if (!clean.trim()) return undefined;

  const grid = gridOf(clean);
  if (grid) {
    // 第一行有数字说明没有表头，补一行空表头
    const hasHead = grid[0].slice(1).every((c) => parseChartNumber(c) === null);
    const data = chartFromGrid(hasHead ? grid : [['', ...grid[0].slice(1).map((_, i) => `系列 ${i + 1}`)], ...grid]);
    if (data && data.series.some((s) => s.values.filter((v) => v !== null).length >= 2)) {
      return { title: '', chart: suggestChartType(data, ''), unit: '', data };
    }
  }

  const pairs = clean.split(/[，,；;。\n、]+/).map(pairOf).filter((p): p is Pair => !!p).slice(0, CHART_MAX_CATEGORIES);
  if (pairs.length < 2) return undefined;
  const { labels, name } = stripCommon(pairs.map((p) => p.label));
  const units = new Set(pairs.map((p) => p.unit).filter(Boolean));
  const unit = units.size === 1 ? [...units][0] : '';
  const data: ChartData = {
    categories: labels.map((l, i) => l || String(i + 1)),
    series: [{ name: name || '数值', values: pairs.map((p) => p.value) }],
  };
  return { title: '', chart: suggestChartType(data, unit), unit, data };
}

/**
 * 按数据的样子推荐图表：占比（单位是 %、加起来约等于 100）→ 环形图；年份、季度、月份这类时间序列 → 折线图（4 个点以上）；
 * 分类多或名字长 → 条形图；其他 → 柱状图。
 */
export function suggestChartType(data: ChartData, unit: string): ChartType {
  const n = data.categories.length;
  const first = data.series[0]?.values ?? [];
  const sum = first.reduce<number>((a, v) => a + (v ?? 0), 0);
  if (data.series.length === 1 && unit === '%' && n >= 2 && n <= 8 && Math.abs(sum - 100) <= 2) return 'donut';
  const timeLike = data.categories.every((c) => /^(19|20)\d{2}|^Q[1-4]|^\d{1,2}\s*月|季度|^第.+[周月季]/.test(c));
  if (timeLike && n >= 4) return 'line';
  if (n > 7 || data.categories.some((c) => Array.from(c).length > 8)) return 'bar';
  return 'column';
}

// ---------- AI 识别 ----------

export function chartPrompt(text: string): AiPrompt {
  const system = [
    '你是数据分析助手。从用户给的文字里找出适合画成一张图表的数据。',
    '规则：只用文字里出现的数字，不要编造；同一个指标在不同时间或不同对象上的值组成一个系列；最多 8 个系列、24 个分类。',
    'type 从 column（柱状）、bar（条形）、line（折线）、area（面积）、pie（饼图）、donut（环形）里选最能说明问题的：时间趋势用 line，占比用 donut，比较大小用 column 或 bar。',
    'title 是一句结论式的图表标题（12 个字以内），unit 是数值单位（没有就留空）。',
    '只输出 JSON：{"title":"…","type":"column","unit":"万元","categories":["2023","2024"],"series":[{"name":"营收","values":[120,260]}]}',
    '如果文字里没有可以画图的数据，输出 {"error":"原因"}。',
  ].join('\n');
  return {
    messages: [{ role: 'system', content: system }, { role: 'user', content: Array.from(text).slice(0, CHART_TEXT_MAX).join('') }],
    options: { temperature: 0.2, json: true, maxTokens: 1500 },
  };
}

export function parseChartDraft(text: string): ChartDraft {
  const raw = extractJson(text);
  if (!isRecord(raw)) throw new AiOutputError('AI 的回答格式不对，请重试一次');
  if (typeof raw.error === 'string' && raw.error) throw new AiOutputError(`没有找到可以画图的数据：${str(raw.error, 80)}`);
  const data = normalizeChartData(raw, () => undefined);
  if (!data || !data.series.some((s) => s.values.some((v) => v !== null))) throw new AiOutputError('没有找到可以画图的数据');
  const unit = str(raw.unit, CHART_UNIT_MAX);
  return {
    title: str(raw.title, CHART_TITLE_MAX),
    chart: isChartType(raw.type) ? raw.type : suggestChartType(data, unit),
    unit,
    data,
  };
}
