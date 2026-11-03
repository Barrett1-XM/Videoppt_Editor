import type { Command } from './types';
import type { Presentation, Section } from '../model/types';
import { createId } from '../model/ids';
import { indexOfSlide } from '../model/queries';
import { DEFAULT_SECTION_NAME, normalizeSections, reconcileSections, sectionName, sectionRanges, withSections } from '../sections/sections';

/** 分节的编辑命令。分节只记开始页（见 core/sections），这里的命令都保证结果仍然是规范的分节。 */

const setSections = (doc: Presentation, list: Section[]) => withSections(doc, doc.slides, normalizeSections(list, doc.slides));

/**
 * 从 slideId 这一页开始新的一节。这一页已经是某一节的开头时什么也不做。
 * 演示原来没有分节、又不是从第一页开始时，前面的页自动成为"默认节"。
 */
export function addSection(slideId: string, name: string): Command {
  const id = createId();
  return {
    label: '新增节',
    run: (doc) => {
      if (indexOfSlide(doc, slideId) < 0 || doc.sections?.some((s) => s.start === slideId)) return doc;
      const list = [...(doc.sections ?? [])];
      if (!list.length && doc.slides[0].id !== slideId) list.push({ id: createId(), name: DEFAULT_SECTION_NAME, start: doc.slides[0].id });
      return setSections(doc, [...list, { id, name: sectionName(name), start: slideId }]);
    },
  };
}

export function renameSection(id: string, name: string): Command {
  return {
    label: '重命名节',
    mergeKey: `section-name:${id}`,
    run: (doc) => {
      const next = sectionName(name);
      if (!doc.sections?.some((s) => s.id === id && s.name !== next)) return doc;
      return { ...doc, sections: doc.sections.map((s) => (s.id === id ? { ...s, name: next } : s)) };
    },
  };
}

/**
 * 删除一节，页面保留：这一节的页并到上一节里（删的是第一节时并到下一节里）。
 * 只剩一节时删掉它就是不分节。
 */
export function removeSection(id: string): Command {
  return {
    label: '删除节',
    run: (doc) => {
      const ranges = sectionRanges(doc);
      const i = ranges.findIndex((r) => r.section.id === id);
      if (i < 0) return doc;
      const rest = ranges.filter((_, k) => k !== i).map((r) => r.section);
      // 删的是第一节：下一节接管第一页
      if (i === 0 && rest.length) rest[0] = { ...rest[0], start: doc.slides[0].id };
      return rest.length > 1 || (rest.length === 1 && rest[0].name !== DEFAULT_SECTION_NAME)
        ? setSections(doc, rest)
        : withSections(doc, doc.slides, undefined);
    },
  };
}

/** 删除一节和它里面所有的页（整份演示至少留一页：删的是唯一的一节时什么也不做） */
export function removeSectionWithSlides(id: string): Command {
  return {
    label: '删除节和页面',
    run: (doc) => {
      const r = sectionRanges(doc).find((x) => x.section.id === id);
      if (!r || r.to - r.from >= doc.slides.length) return doc;
      const slides = [...doc.slides.slice(0, r.from), ...doc.slides.slice(r.to)];
      const kept = { ...doc, sections: doc.sections!.filter((s) => s.id !== id) };
      return withSections(doc, slides, reconcileSections(kept, slides));
    },
    select: (after, before) => {
      const r = sectionRanges(before).find((x) => x.section.id === id);
      return after.slides[Math.min(r?.from ?? 0, after.slides.length - 1)]?.id ?? null;
    },
  };
}

/** 整节上移（dir = -1）或下移（dir = 1）一节：和相邻的那一节交换位置，节里的页一起走 */
export function moveSection(id: string, dir: -1 | 1): Command {
  return {
    label: dir < 0 ? '节上移' : '节下移',
    run: (doc) => {
      const ranges = sectionRanges(doc);
      const i = ranges.findIndex((r) => r.section.id === id);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= ranges.length) return doc;
      const order = [...ranges];
      [order[i], order[j]] = [order[j], order[i]];
      const slides = order.flatMap((r) => doc.slides.slice(r.from, r.to));
      return withSections(doc, slides, normalizeSections(order.map((r) => r.section), slides));
    },
  };
}
