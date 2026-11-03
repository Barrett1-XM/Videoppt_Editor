import type { Presentation, PropItem, RichText, Slide, SlideObject } from '../model/types';
import type { Command } from '../commands/types';
import { EffectCatalog } from '../effects/catalog';
import { plainText } from '../richtext/rich';
import { formatAt, replaceRange } from '../richtext/edit';
import { normalizeNotes } from '../model/notes';
import { objectLabel } from '../objects/items';
import { withObjects } from '../commands/helpers';

/**
 * 查找和替换：在整份演示里找一段文字——智能页面的文字（标题、正文、列表里的每一条）、
 * 自由元素里的字（文本框、形状、表格的每一格、智能图示、图表标题）和演讲备注。
 *
 * 每处文字有一个"位置"（TextLocation），查找给出位置 + 字符范围，替换按位置改回去。
 * 富文本整体当成一串文字（段落之间是换行），替换时保留被替换处第一个字的格式。
 */

export interface FindOptions {
  /** 区分大小写。缺省不区分 */
  matchCase?: boolean;
  /** 全字匹配（只对字母、数字有意义：查 "AI" 不会找到 "AIR"）。缺省否 */
  wholeWord?: boolean;
}

/** 一处文字在哪里 */
export type TextLocation =
  | { kind: 'prop'; key: string }
  | { kind: 'item'; field: string; index: number; key: string }
  | { kind: 'object'; id: string; cell?: [number, number] }
  | { kind: 'diagram'; id: string; index: number; key: 'text' | 'detail' }
  | { kind: 'chart-title'; id: string }
  | { kind: 'notes' };

export interface FindMatch {
  slideId: string;
  /** 第几页（从 0 开始） */
  slideIndex: number;
  at: TextLocation;
  /** 在这处文字里的字符范围 [start, start + length) */
  start: number;
  length: number;
  /** 给用户看的位置："标题"、"文本框：重新定义影像"、"备注" */
  where: string;
  /** 前后文（结果列表里显示） */
  before: string;
  match: string;
  after: string;
}

/** 一处文字：位置、名字、内容 */
interface TextSpot {
  at: TextLocation;
  where: string;
  text: string;
}

const WORD = 'A-Za-z0-9_';

/** 把查找条件变成正则（全局）；查找内容为空返回 null */
export function findPattern(query: string, o: FindOptions = {}): RegExp | null {
  if (!query) return null;
  let src = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  if (o.wholeWord) {
    if (new RegExp(`^[${WORD}]`).test(query)) src = `(?<![${WORD}])` + src;
    if (new RegExp(`[${WORD}]$`).test(query)) src += `(?![${WORD}])`;
  }
  return new RegExp(src, o.matchCase ? 'gu' : 'giu');
}

const str = (v: unknown) => (typeof v === 'string' ? v : '');

/** 一页里所有能找的文字，按页面里的先后（智能页面的字段、自由元素从下到上、备注） */
function spotsOf(slide: Slide): TextSpot[] {
  const out: TextSpot[] = [];
  const meta = EffectCatalog.get(slide.effect);
  for (const f of meta?.fields ?? []) {
    if (f.kind === 'text' || f.kind === 'textarea') {
      const text = str(slide.props[f.key]);
      if (text) out.push({ at: { kind: 'prop', key: f.key }, where: f.label, text });
    } else if (f.kind === 'list') {
      const items = Array.isArray(slide.props[f.key]) ? (slide.props[f.key] as PropItem[]) : [];
      items.forEach((item, index) => {
        for (const sub of f.fields) {
          if (sub.kind !== 'text' && sub.kind !== 'textarea') continue;
          const text = str(item[sub.key]);
          if (text) out.push({ at: { kind: 'item', field: f.key, index, key: sub.key }, where: `${f.itemLabel} ${index + 1} · ${sub.label}`, text });
        }
      });
    }
  }
  for (const o of slide.objects ?? []) out.push(...objectSpots(o));
  if (slide.notes) out.push({ at: { kind: 'notes' }, where: '备注', text: slide.notes });
  return out;
}

function objectSpots(o: SlideObject): TextSpot[] {
  const name = objectLabel(o);
  switch (o.kind) {
    case 'text':
      return [{ at: { kind: 'object', id: o.id }, where: `文本框：${name}`, text: plainText(o.text) }];
    case 'shape':
      return o.text ? [{ at: { kind: 'object', id: o.id }, where: `形状：${name}`, text: plainText(o.text) }] : [];
    case 'table':
      return o.cells.flatMap((row, r) => row.map((cell, c) => ({
        at: { kind: 'object', id: o.id, cell: [r, c] } as TextLocation, where: `表格 第 ${r + 1} 行第 ${c + 1} 列`, text: plainText(cell.text),
      })));
    case 'diagram':
      return o.items.flatMap((item, index) => [
        { at: { kind: 'diagram', id: o.id, index, key: 'text' } as TextLocation, where: `智能图示 第 ${index + 1} 项`, text: item.text },
        ...(item.detail ? [{ at: { kind: 'diagram', id: o.id, index, key: 'detail' } as TextLocation, where: `智能图示 第 ${index + 1} 项说明`, text: item.detail }] : []),
      ]);
    case 'chart':
      return o.options?.title ? [{ at: { kind: 'chart-title', id: o.id }, where: '图表标题', text: o.options.title }] : [];
    default:
      return [];
  }
}

/** 前后文最多带多少个字 */
const CONTEXT = 14;

/** 在整份演示里找；按页面顺序、页面里的先后排好 */
export function findAll(doc: Presentation, query: string, o: FindOptions = {}): FindMatch[] {
  const re = findPattern(query, o);
  if (!re) return [];
  const out: FindMatch[] = [];
  doc.slides.forEach((slide, slideIndex) => {
    for (const spot of spotsOf(slide)) {
      for (const m of spot.text.matchAll(re)) {
        const start = m.index!;
        const end = start + m[0].length;
        out.push({
          slideId: slide.id, slideIndex, at: spot.at, start, length: m[0].length, where: spot.where,
          before: spot.text.slice(Math.max(0, start - CONTEXT), start).replace(/\n/g, ' '),
          match: m[0],
          after: spot.text.slice(end, end + CONTEXT).replace(/\n/g, ' '),
        });
      }
    }
  });
  return out;
}

const sameLocation = (a: TextLocation, b: TextLocation) => JSON.stringify(a) === JSON.stringify(b);

/** 一处文字里要换掉的范围（按 start 排好、不重叠） */
type Edit = { start: number; length: number; text: string };

/** 纯文字按范围替换（从后往前换，前面的位置不受影响） */
function applyPlain(text: string, edits: readonly Edit[]): string {
  return [...edits].sort((a, b) => b.start - a.start).reduce((t, e) => t.slice(0, e.start) + e.text + t.slice(e.start + e.length), text);
}

/** 富文本按范围替换，每处保留被替换的第一个字的格式 */
function applyRich(rt: RichText, edits: readonly Edit[]): RichText {
  return [...edits].sort((a, b) => b.start - a.start).reduce((t, e) => replaceRange(t, e.start, e.start + e.length, e.text, formatAt(t, e.start + 1)), rt);
}

/** 按位置改一页里的文字。editsFor 给出每处文字要换的范围（不换返回空数组）；没有变化返回原页面 */
function rewriteSlide(slide: Slide, editsFor: (at: TextLocation, text: string) => Edit[]): Slide {
  let next = slide;
  const props = { ...slide.props };
  let propsChanged = false;
  for (const spot of spotsOf(slide)) {
    const edits = editsFor(spot.at, spot.text);
    if (!edits.length) continue;
    const at = spot.at;
    switch (at.kind) {
      case 'prop':
        props[at.key] = applyPlain(spot.text, edits);
        propsChanged = true;
        break;
      case 'item': {
        const list = [...(props[at.field] as PropItem[])];
        list[at.index] = { ...list[at.index], [at.key]: applyPlain(spot.text, edits) };
        props[at.field] = list;
        propsChanged = true;
        break;
      }
      case 'notes': {
        const notes = normalizeNotes(applyPlain(spot.text, edits));
        const { notes: _old, ...rest } = next;
        next = notes ? { ...rest, notes } : rest;
        break;
      }
      default:
        next = withObjects(next, (next.objects ?? []).map((o) => (o.id === at.id ? rewriteObject(o, at, edits) : o)));
    }
  }
  return propsChanged ? { ...next, props } : next;
}

function rewriteObject(o: SlideObject, at: TextLocation, edits: Edit[]): SlideObject {
  if (at.kind === 'object') {
    if (o.kind === 'text') return { ...o, text: applyRich(o.text, edits) };
    if (o.kind === 'shape' && o.text) return { ...o, text: applyRich(o.text, edits) };
    if (o.kind === 'table' && at.cell) {
      const [r, c] = at.cell;
      return { ...o, cells: o.cells.map((row, i) => (i !== r ? row : row.map((cell, j) => (j === c ? { ...cell, text: applyRich(cell.text, edits) } : cell)))) };
    }
  }
  if (at.kind === 'diagram' && o.kind === 'diagram') {
    return { ...o, items: o.items.map((item, i) => (i === at.index ? { ...item, [at.key]: applyPlain(item[at.key] ?? '', edits) } : item)) };
  }
  if (at.kind === 'chart-title' && o.kind === 'chart' && o.options?.title) {
    return { ...o, options: { ...o.options, title: applyPlain(o.options.title, edits) } };
  }
  return o;
}

/**
 * 替换一处（查找结果里的当前这一处）。文字在查找之后又改过、对不上了就什么也不做。
 */
export function replaceMatch(match: FindMatch, replacement: string): Command {
  return {
    label: '替换',
    run: (doc) => {
      const slides = doc.slides.map((s) => (s.id !== match.slideId ? s : rewriteSlide(s, (at, text) => (
        sameLocation(at, match.at) && text.slice(match.start, match.start + match.length) === match.match
          ? [{ start: match.start, length: match.length, text: replacement }]
          : []
      ))));
      return slides.every((s, i) => s === doc.slides[i]) ? doc : { ...doc, slides };
    },
    select: () => match.slideId,
  };
}

/** 全部替换：整份演示里所有找得到的地方一起换，一步撤销 */
export function replaceAll(query: string, replacement: string, o: FindOptions = {}): Command {
  const re = findPattern(query, o);
  return {
    label: '全部替换',
    run: (doc) => {
      if (!re) return doc;
      const slides = doc.slides.map((s) => rewriteSlide(s, (_at, text) =>
        [...text.matchAll(re)].map((m) => ({ start: m.index!, length: m[0].length, text: replacement }))));
      return slides.every((s, i) => s === doc.slides[i]) ? doc : { ...doc, slides };
    },
  };
}
