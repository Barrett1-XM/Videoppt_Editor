import type {
  ChartObject, ImageObject, PropItem, RichText, Slide, SlideObject, TextObject, TextParagraph, TextRun,
} from '../model/types';
import type { ElementDef, EffectMeta, FieldDef } from '../effects/types';
import { elementsOf } from '../effects/types';
import { createId } from '../model/ids';
import { objectRef } from '../objects/items';

/**
 * 拆成自由元素：把智能页面上的标题、正文、图片、数据，按它们在画面上的位置，换成同样内容的自由元素
 * （文本框、图片、图表）。拆完这一页就是空白页，所有东西都能单独拖动、改样式，也能和别的页做平滑转场。
 *
 * 位置由画面量出来（rects：元素名 → 舞台上的框），这里只管"放什么"：纯函数，可测试。
 * 光效、装饰线、3D 模型这类做不成自由元素的东西不拆（拆完就没有了），界面上会先说明。
 */

/** 舞台上的框：中心、宽高（舞台单位，y 向上） */
export interface StageRect {
  x: number;
  y: number;
  w: number;
  h: number;
  /** 量到的每一行字（有的话按它定字号和位置，比按框估算准） */
  lines?: readonly MeasuredLine[];
}

/** 画面上量到的一行字（或自动折行的一段正文）：所占的框、字号（舞台单位）、折成了几行（缺省一行） */
export interface MeasuredLine extends StageRect {
  size: number;
  rows?: number;
}

/** 一行字大约占字高的 1.3 倍 */
const LINE = 1.3;
const SIZE_MIN = 0.12;
const SIZE_MAX = 1.4;
/** 这些元素是标题一类：用标题字体、加粗、标题色 */
const HEADING_KEYS = new Set(['title', 'number', 'quote', 'kicker', 'stat', 'm', 'plan', 'brand']);

const str = (v: unknown) => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '');

/** 字段定义（列表字段里的子字段也找得到） */
function fieldOf(meta: EffectMeta, key: string, list?: string): FieldDef | undefined {
  if (list) {
    const f = meta.fields.find((x) => x.key === list);
    return f?.kind === 'list' ? f.fields.find((x) => x.key === key) : undefined;
  }
  return meta.fields.find((x) => x.key === key);
}

/** 一块要拆出来的文字：一段或两段（标题 + 说明），第二段小一号 */
interface TextPart {
  /** 标题上面的小标签（单独拆成一个文本框） */
  kicker?: string;
  head: string;
  /** 跟在标题后面的单位（数字后面的"万""%"），小一号、强调色 */
  unit?: string;
  body?: string;
  heading: boolean;
  /** 说明文字的字号是标题的多少（数字下面的说明小得多） */
  ratio?: number;
}

/** 元素里放的是什么 */
type Content =
  | { kind: 'text'; part: TextPart }
  | { kind: 'image'; src: string; caption?: TextPart }
  | { kind: 'chart'; chart: Pick<ChartObject, 'chart' | 'data' | 'options'> };

/** 数字（带前缀，不带单位） */
const number = (item: Record<string, unknown>) => `${str(item.prefix)}${Number(item.value ?? 0).toFixed(Math.max(0, Math.min(3, Number(item.decimals ?? 0))))}`;
/** 单位：数字页上画得比数字小，和引擎里滚动数字的单位一样大 */
const UNIT_RATIO = 0.42;
const unitOf = (item: Record<string, unknown>) => str(item.unit).trim() || undefined;

/** 列表里的一条 → 内容（不同页面的列表字段长得不一样，按字段认） */
function itemContent(item: PropItem, base: string): Content | null {
  const image = str(item.photo ?? item.image);
  const head = 'value' in item ? number(item) : str(item.head ?? item.name ?? item.date ?? item.label);
  const body = [item.desc, item.label && 'value' in item ? item.label : undefined, item.role, item.text, item.price !== undefined ? `${str(item.price)}${str(item.unit)}` : undefined, item.features, 'value' in item ? undefined : item.value]
    .map(str).filter(Boolean).join('\n');
  const stat = 'value' in item;
  const part: TextPart = { head, unit: stat ? unitOf(item) : undefined, body: body || undefined, heading: HEADING_KEYS.has(base), ratio: stat ? 0.42 : undefined };
  if (image) return { kind: 'image', src: image, caption: head || body ? part : undefined };
  return head || body ? { kind: 'text', part } : null;
}

/** 一个元素里的内容；拆不出来的返回 null */
export function elementContent(meta: EffectMeta, slide: Slide, el: ElementDef): Content | null {
  const p = slide.props;
  if (el.item) {
    const list = p[el.item.field];
    const item = Array.isArray(list) ? list[el.item.index] : undefined;
    return item ? itemContent(item, el.key.replace(/\d+$/, '')) : null;
  }
  switch (el.key) {
    case 'chart': {
      if (meta.type === 'compare') {
        return { kind: 'chart', chart: {
          chart: 'column',
          data: { categories: [str(p.leftLabel), str(p.rightLabel)], series: [{ name: str(p.title) || '对比', values: [Number(p.leftValue) || 0, Number(p.rightValue) || 0] }] },
          options: { legend: false, labels: true, unit: str(p.unit) || undefined },
        } };
      }
      const data = Array.isArray(p.data) ? p.data : [];
      const type = p.chartType === 'line' ? 'line' : p.chartType === 'ring' ? 'donut' : 'column';
      return { kind: 'chart', chart: {
        chart: type,
        data: { categories: data.map((d) => str(d.label)), series: [{ name: str(p.title) || '数据', values: data.map((d) => Number(d.value) || 0) }] },
        options: { legend: false, labels: true, unit: str(p.unit) || undefined },
      } };
    }
    case 'number':
      if (meta.type === 'number') return { kind: 'text', part: { head: number(p), unit: unitOf(p), heading: true } };
      break;
    case 'product':
    case 'phone':
    case 'logo':
    case 'qr': {
      const src = str(p.image ?? p.screen ?? p.logo ?? p.qr);
      if (src) return { kind: 'image', src };
      if (el.key === 'logo' && str(p.brand)) return { kind: 'text', part: { head: str(p.brand), heading: true } };
      return null;
    }
    case 'title':
      // 图文分栏的小标签画在标题元素里：一起拆出来
      if (meta.type === 'imagetext' && str(p.title).trim()) {
        return { kind: 'text', part: { kicker: str(p.tag).trim() || undefined, head: str(p.title).trim(), heading: true } };
      }
      break;
    case 'author':
      return str(p.author) ? { kind: 'text', part: { head: str(p.author), body: str(p.role) || undefined, heading: false } } : null;
  }
  const f = fieldOf(meta, el.key);
  if (!f) return null;
  if (f.kind === 'image') return str(p[el.key]) ? { kind: 'image', src: str(p[el.key]) } : null;
  if (f.kind === 'text' || f.kind === 'textarea') {
    const t = str(p[el.key]).trim();
    return t ? { kind: 'text', part: { head: t, heading: HEADING_KEYS.has(el.key) } } : null;
  }
  return null;
}

/** 一行文字有多宽（以字高为单位）：汉字一个字高，西文、数字大约一半 */
export function textEm(line: string): number {
  let w = 0;
  for (const ch of line) w += /[\u2e80-\u9fff\uf900-\ufaff\uff00-\uffef]/.test(ch) ? 1 : 0.56;
  return w;
}

/**
 * 能放进框里的最大字号：每一段按框宽自动换行，所有行加起来不超过框高。
 * 说明文字（body）是标题的 ratio 倍大。
 */
export function fitSize(head: string, body: string | undefined, w: number, h: number, ratio: number): number {
  const rows = (text: string, size: number) =>
    text.split('\n').reduce((n, line) => n + Math.max(1, Math.ceil((textEm(line) * size) / Math.max(0.1, w))), 0);
  const height = (size: number) => LINE * size * (rows(head, size) + (body ? rows(body, size * ratio) * ratio : 0));
  let lo = SIZE_MIN, hi = SIZE_MAX;
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    if (height(mid) <= h) lo = mid;
    else hi = mid;
  }
  return lo;
}

/** 说明文字的字号是标题的多少 */
const BODY_RATIO = 0.62;

/** 文本框比量到的字宽一些：字体的实际字宽、字间距比估算的大一点，免得多折一行 */
const BOX_SLACK = 1.12;

/** 几个框合起来的外框 */
export function unionRect(rects: readonly StageRect[]): StageRect {
  const l = Math.min(...rects.map((r) => r.x - r.w / 2));
  const rt = Math.max(...rects.map((r) => r.x + r.w / 2));
  const b = Math.min(...rects.map((r) => r.y - r.h / 2));
  const t = Math.max(...rects.map((r) => r.y + r.h / 2));
  return { x: (l + rt) / 2, y: (b + t) / 2, w: rt - l, h: t - b };
}

/**
 * 字号和说明文字的比例。量到了每一行：最高的一行就是标题的字号，最矮的一行（比标题小一截的话）定说明文字的比例；
 * 没量到就按框的大小估算。
 */
export function measuredSize(part: TextPart, r: StageRect): { size: number; ratio: number; box: StageRect } {
  const fallback = part.ratio ?? BODY_RATIO;
  if (!r.lines?.length) return { size: fitSize(part.head + (part.unit ?? ''), part.body, r.w, r.h, fallback), ratio: fallback, box: r };
  const sizes = r.lines.map((l) => l.size);
  const max = Math.max(...sizes);
  const min = Math.min(...sizes);
  const size = Math.min(SIZE_MAX, Math.max(SIZE_MIN, max));
  const ratio = part.body && min < max * 0.92 ? min / max : fallback;
  return { size, ratio, box: unionRect(r.lines) };
}

/**
 * 原来是居中排的吗。量到了长短不一的几行：各行中心对得齐就是居中，左边对得齐就是靠左；
 * 只有一行（或没量到）时，看它是不是在画面正中。
 */
export function isCentered(r: StageRect): boolean {
  const lines = r.lines ?? [];
  const widths = lines.map((l) => l.w);
  if (lines.length >= 2 && Math.max(...widths) - Math.min(...widths) > Math.max(...widths) * 0.1) {
    const spread = (v: number[]) => Math.max(...v) - Math.min(...v);
    return spread(lines.map((l) => l.x)) < spread(lines.map((l) => l.x - l.w / 2));
  }
  return Math.abs(r.x) < r.w * 0.2;
}

const round = (v: number) => Math.round(v * 1000) / 1000;

/** 文字放进框里：字号按量到的行（或放得下的最大值）；原来居中的居中对齐，其他的左边对齐原来的位置 */
function textObject(part: TextPart, rect: StageRect, delay: number): TextObject {
  const { size, ratio, box: r } = measuredSize(part, rect);
  const paragraphs = part.head.split('\n').length + (part.body?.split('\n').length ?? 0);
  const wrapped = (rect.lines ?? []).reduce((n, l) => n + (l.rows ?? 1), 0) > paragraphs;
  // 原来就是自动折行的段落：框宽照原样，折行的位置才和原来一样
  const w = Math.max(0.4, wrapped ? r.w : r.w * BOX_SLACK);
  const centered = isCentered(rect);
  const x = centered ? r.x : r.x - r.w / 2 + w / 2;
  const paragraph = (t: string, extra: Partial<TextRun>): TextParagraph[] => t.split('\n').map((line) => ({ runs: line ? [{ text: line, ...extra }] : [] }));
  const head = paragraph(part.head, {});
  if (part.unit) head[0] = { ...head[0], runs: [...head[0].runs, { text: part.unit, size: round(size * UNIT_RATIO), color: 'accent' }] };
  const text: RichText = [
    ...head,
    ...(part.body ? paragraph(part.body, { size: round(Math.max(SIZE_MIN, size * ratio)), bold: false, color: 'muted' }) : []),
  ];
  return {
    id: createId(), kind: 'text', x, y: r.y, w, text,
    style: {
      font: part.heading ? 'heading' : 'body', size: round(size),
      weight: part.heading ? 700 : 400, color: part.heading ? 'heading' : 'body',
      align: centered ? 'center' : 'left', lineHeight: LINE,
    },
    motion: { preset: 'rise', delay },
  };
}

/** 带小标签的标题：小标签是最上面一行（没量到就占框的上面一截），标题是其余的行 */
function kickerObjects(part: TextPart & { kicker: string }, r: StageRect, delay: number): TextObject[] {
  const lines = [...(r.lines ?? [])].sort((a, b) => b.y - a.y);
  const KICKER_SHARE = 0.22;
  const [top, rest] = lines.length >= 2
    ? [{ ...unionRect([lines[0]]), lines: [lines[0]] }, { ...unionRect(lines.slice(1)), lines: lines.slice(1) }]
    : [
      { x: r.x, y: r.y + r.h / 2 - (r.h * KICKER_SHARE) / 2, w: r.w, h: r.h * KICKER_SHARE },
      { x: r.x, y: r.y - (r.h * KICKER_SHARE) / 2, w: r.w, h: r.h * (1 - KICKER_SHARE) },
    ];
  const kicker = textObject({ head: part.kicker, heading: false }, top, delay);
  kicker.style = { ...kicker.style, weight: 700, color: 'accent' };
  return [kicker, textObject({ ...part, kicker: undefined }, rest, delay + 0.1)];
}

function objectsFor(c: Content, r: StageRect, delay: number): SlideObject[] {
  switch (c.kind) {
    case 'text': {
      const { kicker } = c.part;
      return kicker ? kickerObjects({ ...c.part, kicker }, r, delay) : [textObject(c.part, r, delay)];
    }
    case 'chart': return [{ id: createId(), kind: 'chart', x: r.x, y: r.y, w: r.w, h: r.h, ...c.chart, motion: { preset: 'fade', delay } }];
    case 'image': {
      if (!c.caption) return [{ id: createId(), kind: 'image', src: c.src, x: r.x, y: r.y, w: r.w, h: r.h, motion: { preset: 'rise', delay } } satisfies ImageObject];
      // 头像一类：图在上面（正方形），字在下面
      const side = Math.min(r.w, r.h * 0.62);
      const textH = r.h - side;
      return [
        { id: createId(), kind: 'image', src: c.src, x: r.x, y: r.y + r.h / 2 - side / 2, w: side, h: side, radius: side / 2, motion: { preset: 'rise', delay } } satisfies ImageObject,
        textObject(c.caption, { x: r.x, y: r.y - r.h / 2 + textH / 2, w: r.w, h: textH * 0.8 }, delay + 0.1),
      ];
    }
  }
}

export interface DetachResult {
  slide: Slide;
  /** 拆出来的元素个数 */
  count: number;
  /** 没法拆、拆完会消失的元素名（光效、装饰线、3D 模型……） */
  dropped: string[];
}

/**
 * 拆成自由元素。rects 是各个元素在画面上量出来的框（量不到的元素跳过）。
 * 拆出来的元素放在页面原有的自由元素下面，入场按原来的先后顺序上浮；页面变成空白页，
 * 保留单页风格、背景、转场、备注；原来效果元素上的点击动画、入场动画、布局调整去掉，自由元素上的点击动画保留。
 */
export function detachSlide(slide: Slide, meta: EffectMeta, rects: ReadonlyMap<string, StageRect>): DetachResult {
  const made: SlideObject[] = [];
  const dropped: string[] = [];
  for (const el of elementsOf(meta, slide.props, slide.variant)) {
    if (slide.elements?.[el.key]?.hidden) continue;
    const r = rects.get(el.key);
    const c = r ? elementContent(meta, slide, el) : null;
    if (!r || !c) {
      if (r) dropped.push(el.label);
      continue;
    }
    made.push(...objectsFor(c, r, Math.round(el.enterAt * 100) / 100));
  }
  const objects = slide.objects ?? [];
  const keepRefs = new Set(objects.map((o) => objectRef(o.id)));
  const next: Slide = { id: slide.id, effect: 'blank', duration: slide.duration, props: {}, objects: [...made, ...objects] };
  for (const k of ['look', 'background', 'transition', 'notes', 'hideFooter'] as const) {
    if (slide[k] !== undefined) (next as unknown as Record<string, unknown>)[k] = slide[k];
  }
  const builds = slide.builds?.filter((b) => keepRefs.has(b.ref));
  if (builds?.length) next.builds = builds;
  return { slide: next, count: made.length, dropped };
}
