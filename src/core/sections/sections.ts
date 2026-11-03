import type { Presentation, Section, Slide } from '../model/types';
import { createId } from '../model/ids';

/**
 * 分节：按页面顺序把演示分成几段。文档里每节只记"从哪一页开始"（Section.start），
 * 一节到下一节开始之前结束，所以插入、复制页面时不用改分节——新页面自然落在它前面那一页所在的节里。
 *
 * 规则（和 PowerPoint 一样）：
 * - 第一节总是从第一页开始。在中间加第一个分节时，前面的页面自动成为"默认节"。
 * - 删除一节的第一页、把它移走时，这一节从它的下一页开始；一节里的页都没了，这一节也就没了。
 */

/** 第一页前面自动补上的那一节叫什么 */
export const DEFAULT_SECTION_NAME = '默认节';
const NAME_MAX = 40;

/** 节名：去掉首尾空白、限制长度；空的用"未命名节" */
export const sectionName = (raw: unknown) => (typeof raw === 'string' ? raw.trim().slice(0, NAME_MAX) : '') || '未命名节';

/** 规范化：去掉开始页不存在、重复的节，按页面顺序排好，保证第一节从第一页开始。没有分节返回 undefined */
export function normalizeSections(raw: unknown, slides: readonly Slide[]): Section[] | undefined {
  if (!Array.isArray(raw) || !slides.length) return undefined;
  const index = new Map(slides.map((s, i) => [s.id, i]));
  const ids = new Set<string>();
  const starts = new Set<string>();
  const list: Section[] = [];
  for (const r of raw as Partial<Section>[]) {
    if (!r || typeof r.start !== 'string' || !index.has(r.start) || starts.has(r.start)) continue;
    let id = typeof r.id === 'string' && r.id ? r.id : createId();
    if (ids.has(id)) id = createId();
    ids.add(id);
    starts.add(r.start);
    list.push({ id, name: sectionName(r.name), start: r.start });
  }
  if (!list.length) return undefined;
  list.sort((a, b) => index.get(a.start)! - index.get(b.start)!);
  if (list[0].start !== slides[0].id) list.unshift({ id: createId(), name: DEFAULT_SECTION_NAME, start: slides[0].id });
  return list;
}

/** 一节和它包含的页面范围 [from, to)（页面下标） */
export interface SectionRange {
  section: Section;
  from: number;
  to: number;
}

/** 按节分好的页面范围；没有分节时返回空数组 */
export function sectionRanges(doc: Pick<Presentation, 'slides' | 'sections'>): SectionRange[] {
  const sections = doc.sections ?? [];
  if (!sections.length) return [];
  const index = new Map(doc.slides.map((s, i) => [s.id, i]));
  const starts = sections
    .map((section) => ({ section, from: index.get(section.start) ?? -1 }))
    .filter((r) => r.from >= 0)
    .sort((a, b) => a.from - b.from);
  if (!starts.length) return [];
  // 第一节总是从第一页开始（文档规范化保证了这一点，这里再兜一次底）
  starts[0] = { ...starts[0], from: 0 };
  return starts.map((r, i) => ({ ...r, to: i + 1 < starts.length ? starts[i + 1].from : doc.slides.length }));
}

/** 某一页所在的节；没有分节返回 null */
export function sectionOfSlide(doc: Pick<Presentation, 'slides' | 'sections'>, slideId: string): SectionRange | null {
  const i = doc.slides.findIndex((s) => s.id === slideId);
  return sectionRanges(doc).find((r) => i >= r.from && i < r.to) ?? null;
}

/**
 * 页面增删、挪动之后重新定每节的开始页。before 是改之前的文档，slides 是改之后的页面顺序，
 * moved 是挪过位置的页（新插入的页也算）：它们归到新位置前面那一页所在的节（挪到最前面的归第一节），
 * 其余的页留在原来的节里。一页都不剩的节去掉。返回新的分节（没有分节时 undefined）。
 */
export function reconcileSections(before: Pick<Presentation, 'slides' | 'sections'>, slides: readonly Slide[], moved: ReadonlySet<string> = new Set()): Section[] | undefined {
  const ranges = sectionRanges(before);
  if (!ranges.length || !slides.length) return undefined;
  const owner = new Map<string, string>();
  for (const r of ranges) for (let i = r.from; i < r.to; i++) owner.set(before.slides[i].id, r.section.id);
  const member: string[] = [];
  slides.forEach((s, i) => {
    const own = moved.has(s.id) ? undefined : owner.get(s.id);
    member.push(own ?? (i > 0 ? member[i - 1] : ''));
  });
  // 挪到最前面的页：归到后面第一页所在的节
  const first = member.findIndex(Boolean);
  for (let i = 0; i < first; i++) member[i] = member[first];
  const starts = new Map<string, string>();
  slides.forEach((s, i) => { if (member[i] && (i === 0 || member[i - 1] !== member[i]) && !starts.has(member[i])) starts.set(member[i], s.id); });
  const next = ranges.flatMap((r) => (starts.has(r.section.id) ? [{ ...r.section, start: starts.get(r.section.id)! }] : []));
  return normalizeSections(next, slides);
}

/** 换上新的页面和分节；分节为空时去掉字段 */
export function withSections(doc: Presentation, slides: Slide[], sections: Section[] | undefined): Presentation {
  const next: Presentation = { ...doc, slides };
  if (sections?.length) next.sections = sections;
  else delete next.sections;
  return next;
}
