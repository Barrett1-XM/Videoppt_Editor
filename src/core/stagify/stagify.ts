import type { ChartObject, ImageObject, PropItem, Slide, SlideObject, SlideProps, TextParagraph } from '../model/types';
import { EffectCatalog } from '../effects/catalog';
import { normalizeProps } from '../effects/props';
import { paragraphText } from '../richtext/rich';
import { STAGE } from '../layout/stage';

/**
 * 发布会化：把普通的幻灯片（导入的 PowerPoint 页、自己用自由元素摆的页）换成发布会风格的智能页面。
 *
 * 先读懂这一页（analyzeSlide）：最大的字是标题，其余的字按阅读顺序排成条目，再看有没有图片、图表、表格；
 * 再按内容选页面类型（suggestSmartPage）：只有标题 → 标题页、章节页、大字页；带数字的几条 → 数字页；
 * 带年份的几条 → 时间线；两到五条 → 要点页；一张大图 → 大图页；图加字 → 图文页；单系列图表 → 数据图表页。
 * 认不出来的页（表格、多系列图表、条目太多）保持原样，不硬套。纯函数，界面先预览再应用。
 */

export interface StagifySuggestion {
  effect: string;
  variant?: string;
  props: SlideProps;
  /** 为什么换成这种页面（给用户看） */
  reason: string;
}

/** 一段文字（条目）：内容和缩进级别 */
export interface TextItem {
  text: string;
  level: number;
}

export interface SlideContent {
  title?: string;
  /** 标题以外的文字，按阅读顺序 */
  items: TextItem[];
  /** 图片，大的在前 */
  images: ImageObject[];
  charts: ChartObject[];
  /** 表格、智能图示：智能页面放不下，有它们的页不换 */
  complex: number;
  /** 自己摆的图形：没有字的形状、线条、图标 */
  graphics: number;
}

/** 可以发布会化的页：空白页面上摆着自由元素 */
export const canStagify = (s: Slide) => s.effect === 'blank' && (s.objects ?? []).some((o) => !o.locked && !o.hidden);

interface Block {
  paragraphs: TextParagraph[];
  size: number;
  x: number;
  y: number;
}

/** 一段文字最大的字号 */
const sizeOf = (o: { style?: { size: number }; textStyle?: { size: number } }, ps: readonly TextParagraph[]) => {
  const base = o.style?.size ?? o.textStyle?.size ?? 0.26;
  return Math.max(base, ...ps.flatMap((p) => p.runs.map((r) => r.size ?? base)));
};

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();
/** 页码、日期这类角落里的小字 */
const isChrome = (text: string) => /^\d{1,3}$/.test(text) || /^\d{4}[/.-]\d{1,2}[/.-]\d{1,2}$/.test(text);

/** 读懂一页：标题、条目、图片、图表（母版带来的装饰、隐藏的元素不算） */
export function analyzeSlide(slide: Slide): SlideContent {
  const objects = (slide.objects ?? []).filter((o) => !o.locked && !o.hidden);
  const blocks: Block[] = [];
  for (const o of objects) {
    const ps = o.kind === 'text' ? o.text : o.kind === 'shape' ? o.text ?? [] : [];
    const visible = ps.filter((p) => clean(paragraphText(p)));
    if (!visible.length || (visible.length === 1 && isChrome(clean(paragraphText(visible[0]))))) continue;
    blocks.push({ paragraphs: visible, size: sizeOf(o as never, visible), x: o.x, y: o.y });
  }
  // 标题：字最大的一块（一样大取最上面的），而且不超过两段
  const sorted = [...blocks].sort((a, b) => b.size - a.size || b.y - a.y);
  const top = sorted[0];
  const title = top && top.paragraphs.length <= 2 && (blocks.length === 1 || top.size > sorted[1].size * 1.15 || top.y >= sorted[1].y) ? top : undefined;
  const rest = blocks.filter((b) => b !== title).sort((a, b) => b.y - a.y || a.x - b.x);
  const items = rest.flatMap((b) => b.paragraphs.map((p) => ({ text: clean(paragraphText(p)), level: p.level ?? 0 })));
  const area = (o: SlideObject) => o.w * ('h' in o && typeof o.h === 'number' ? o.h : 0);
  return {
    title: title ? clean(title.paragraphs.map(paragraphText).join(' ')) : undefined,
    items,
    images: objects.filter((o): o is ImageObject => o.kind === 'image').sort((a, b) => area(b) - area(a)),
    charts: objects.filter((o): o is ChartObject => o.kind === 'chart'),
    complex: objects.filter((o) => o.kind === 'table' || o.kind === 'diagram').length,
    graphics: objects.filter((o) => o.kind === 'line' || o.kind === 'icon' || (o.kind === 'shape' && !o.text?.length)).length,
  };
}

// ---------- 认内容 ----------

const NUMBER = /([+-]?)(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d+))?/;
const UNIT = /^\s*(%|‰|[万亿千百]?[元个人倍件台家次年天秒米克吨]|[万亿千百]|[a-zA-Z]{1,3}\+?|\+|×)?/;
const CURRENCY = /^[¥$￥€£]$/;
const TRIM = /^[\s：:，,、—–-]+|[\s：:，,、—–-]+$/g;

/** "营收增长 35%"、"¥ 1.2 亿 销售额" → 数字页的一条 */
export function parseStat(text: string): PropItem | null {
  if (text.length > 40) return null;
  const m = NUMBER.exec(text);
  if (!m) return null;
  const before = text.slice(0, m.index).trim();
  const after = text.slice(m.index + m[0].length);
  const u = UNIT.exec(after)!;
  const currency = CURRENCY.test(before);
  const label = `${currency ? '' : before} ${after.slice(u[0].length)}`.replace(TRIM, '').replace(/\s+/g, ' ');
  const decimals = Math.min(3, m[3]?.length ?? 0);
  const value = Number(m[2].replace(/,/g, '') + (m[3] ? `.${m[3]}` : '')) * (m[1] === '-' ? -1 : 1);
  return { prefix: currency ? before : '', value, decimals, unit: u[1] ?? '', label };
}

const DATE = /^\s*((?:19|20)\d{2}(?:\s*[年./-]\s*\d{1,2}\s*月?)?\s*年?|\d{1,2}\s*月|Q[1-4])\s*[：:、—–\-\s]\s*(.+)$/;

/** "2019 年：公司成立" → 时间线的一个节点 */
export function parseMilestone(text: string): PropItem | null {
  const m = DATE.exec(text);
  return m ? { date: m[1].replace(/\s+/g, ''), text: m[2].trim() } : null;
}

const HEAD_DESC = /^(.{1,24}?)\s*[：:—–]\s*(.+)$/;

/** 要点：缩进的段落并进上一条的说明；"标题：说明"拆成两半 */
export function toBullets(items: readonly TextItem[]): PropItem[] {
  const out: PropItem[] = [];
  for (const it of items) {
    const last = out[out.length - 1];
    if (it.level > 0 && last) {
      last.desc = last.desc ? `${last.desc}\n${it.text}` : it.text;
      continue;
    }
    const m = HEAD_DESC.exec(it.text);
    out.push(m ? { head: m[1].trim(), desc: m[2].trim() } : { head: it.text, desc: '' });
  }
  return out;
}

const SECTION = /^(第\s*[一二三四五六七八九十\d]+\s*[章节部分篇]|part\s*\d+|chapter\s*\d+|\d{1,2})\s*[.、:：|\s]\s*(.+)$/i;
const ENDING = /谢谢|感谢|thank|q\s*&\s*a|结束|再见/i;
const QUOTE = /^["“「『]/;

const CHART_TYPE: Record<ChartObject['chart'], string> = { column: 'bar', bar: 'bar', line: 'line', area: 'line', pie: 'ring', donut: 'ring' };

/** 图表 → 数据图表页：只要一个系列、2～6 个数、都不小于 0 */
function chartPage(c: ChartObject, content: SlideContent): StagifySuggestion | null {
  const s = c.data.series;
  const values = s[0]?.values ?? [];
  if (s.length !== 1 || values.length < 2 || values.length > 6 || values.some((v) => v === null || v < 0)) return null;
  const note = content.items.map((i) => i.text).join('\n');
  return {
    effect: 'chart',
    variant: note ? 'side' : undefined,
    props: {
      title: content.title ?? c.options?.title ?? s[0].name,
      chartType: CHART_TYPE[c.chart],
      data: c.data.categories.map((label, i) => ({ label, value: values[i] ?? 0 })),
      unit: c.options?.unit ?? '',
      note,
    },
    reason: '图表 → 数据图表页（柱子、折线会动起来）',
  };
}

/** 只有标题（和一行副标题）的页 */
function titlePage(title: string, subtitle: string, at: { index: number; count: number }): StagifySuggestion {
  if (at.index === 0) return { effect: 'title', props: { title, subtitle }, reason: '第一页 → 开场标题页' };
  if (at.index === at.count - 1 && ENDING.test(title)) return { effect: 'outro', props: { brand: title, slogan: subtitle }, reason: '最后一页 → 收尾页' };
  const sec = SECTION.exec(title);
  if (sec) return { effect: 'section', props: { number: sec[1].replace(/\s+/g, ''), title: sec[2].trim(), subtitle }, reason: '章节标题 → 章节页' };
  if (QUOTE.test(title)) return { effect: 'quote', props: { quote: title.replace(/^["“「『]|["”」』]$/g, ''), author: subtitle }, reason: '引用 → 金句页' };
  return { effect: 'headline', props: { title, subtitle }, reason: '一句话 → 大字页' };
}

/** 一页的发布会化方案：换成什么，或者为什么保持原样 */
export type StagifyPlan = { suggestion: StagifySuggestion } | { keep: string };

/** 自己摆的图形（没有字的形状、线条、图标）到这么多，说明这一页是精心排的图，不硬套 */
const GRAPHICS_LIMIT = 3;

const keep = (reason: string): StagifyPlan => ({ keep: reason });
const use = (suggestion: StagifySuggestion): StagifyPlan => ({ suggestion });

/** 给一页选智能页面 */
export function planStagify(slide: Slide, at: { index: number; count: number }): StagifyPlan {
  if (!canStagify(slide)) return keep('不是普通页面');
  const c = analyzeSlide(slide);
  if (c.complex) return keep('有表格或智能图示，智能页面放不下');
  if (c.graphics >= GRAPHICS_LIMIT) return keep('自己摆的图形比较多，保留原来的排版');
  const title = c.title ?? '';
  const texts = c.items.map((i) => i.text);

  if (c.charts.length) {
    const page = c.charts.length === 1 && !c.images.length ? chartPage(c.charts[0], c) : null;
    return page ? use(page) : keep('多组数据或多个图表，数据图表页放不下');
  }

  if (c.images.length) {
    const img = c.images[0];
    const big = img.w * img.h >= STAGE.w * STAGE.h * 0.45;
    if (big && texts.length <= 1) {
      return use({ effect: 'photo', props: { image: img.src, title, caption: texts[0] ?? '' }, reason: '整页大图 → 大图页' });
    }
    if (c.images.length === 1 && (title || texts.length)) {
      return use({
        effect: 'imagetext', variant: img.x <= 0 ? 'left' : 'right',
        props: { tag: '', title: title || texts[0], body: (title ? texts : texts.slice(1)).join('\n'), image: img.src },
        reason: '图片加文字 → 图文页',
      });
    }
    return keep(c.images.length > 1 ? '有好几张图片，保留原来的排版' : '只有图片没有文字');
  }

  if (!texts.length) return title ? use(titlePage(title, '', at)) : keep('没有文字');
  if (texts.length === 1 && texts[0].length <= 40 && title) return use(titlePage(title, texts[0], at));
  if (!title && texts.length === 1) return use(titlePage(texts[0], '', at));

  // 先认时间线：年份也是数字，不能当成数字页
  const milestones = texts.map(parseMilestone);
  if (texts.length >= 3 && texts.length <= 6 && milestones.every((m) => m)) {
    return use({ effect: 'timeline', props: { title, milestones: milestones as PropItem[] }, reason: '按时间的几件事 → 时间线' });
  }
  const stats = texts.map(parseStat);
  if (texts.length >= 2 && texts.length <= 4 && stats.every((s) => s)) {
    return use({ effect: 'stats', variant: texts.length === 4 ? 'list' : undefined, props: { title, items: stats as PropItem[] }, reason: '几个关键数字 → 数字页（数字会滚动）' });
  }
  const bullets = toBullets(c.items);
  if (bullets.length >= 2 && bullets.length <= 5) {
    const short = bullets.length <= 3 && bullets.every((b) => String(b.desc).length <= 40);
    return use({ effect: 'bullets', variant: short ? undefined : 'rows', props: { title, items: bullets }, reason: `${bullets.length} 条要点 → 要点页（逐条出现）` });
  }
  return keep(bullets.length > 5 ? `有 ${bullets.length} 条，要点页最多放 5 条` : '认不出这一页的结构');
}

/** 给一页选智能页面；不适合换的返回 null */
export function suggestSmartPage(slide: Slide, at: { index: number; count: number }): StagifySuggestion | null {
  const plan = planStagify(slide, at);
  return 'suggestion' in plan ? plan.suggestion : null;
}

/**
 * 换成智能页面：保留 id（选中、撤销都对得上）、演讲备注和"不显示页脚"；原来的元素、背景、单页风格、
 * 转场、点击动画都去掉（交给模板和画面风格）。没给的文字字段填空，免得露出示例文字。
 */
export function stagifySlide(slide: Slide, s: StagifySuggestion): Slide {
  const meta = EffectCatalog.require(s.effect);
  const raw: Record<string, unknown> = { ...s.props };
  for (const f of meta.fields) if (f.kind !== 'list' && f.kind !== 'number' && f.kind !== 'select' && raw[f.key] === undefined) raw[f.key] = '';
  const next: Slide = { id: slide.id, effect: s.effect, duration: meta.defaultDuration, props: normalizeProps(meta, raw) };
  if (s.variant && meta.variants.some((v) => v.id === s.variant)) next.variant = s.variant;
  if (slide.notes) next.notes = slide.notes;
  if (slide.hideFooter) next.hideFooter = true;
  return next;
}
