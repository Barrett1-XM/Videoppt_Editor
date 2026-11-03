import type { Command } from './types';
import type { Guide, Presentation } from '../model/types';
import { createId } from '../model/ids';
import { MAX_GUIDES } from '../layout/guides';

/** 参考线的编辑命令（参考线是文档的一部分，可以撤销；见 core/layout/guides） */

const withGuides = (doc: Presentation, guides: Guide[]): Presentation => {
  const next = { ...doc };
  if (guides.length) next.guides = guides;
  else delete next.guides;
  return next;
};

const round = (v: number) => Math.round(v * 1000) / 1000;

/** 加一条参考线。id 可以由调用方给（从标尺拖出来时，接下来的拖动要接着改同一条） */
export function addGuide(axis: Guide['axis'], at: number, id = createId()): Command {
  return {
    label: '添加参考线',
    // 和接下来的拖动合成一步撤销
    mergeKey: `guide:${id}`,
    run: (doc) => ((doc.guides?.length ?? 0) >= MAX_GUIDES || doc.guides?.some((g) => g.id === id)
      ? doc
      : withGuides(doc, [...(doc.guides ?? []), { id, axis, at: round(at) }])),
  };
}

/** 移动参考线。拖动过程中的连续移动合并成一步撤销 */
export function moveGuide(id: string, at: number): Command {
  return {
    label: '移动参考线',
    mergeKey: `guide:${id}`,
    run: (doc) => {
      const next = round(at);
      if (!doc.guides?.some((g) => g.id === id && g.at !== next)) return doc;
      return withGuides(doc, doc.guides.map((g) => (g.id === id ? { ...g, at: next } : g)));
    },
  };
}

export function removeGuide(id: string): Command {
  return {
    label: '删除参考线',
    run: (doc) => (doc.guides?.some((g) => g.id === id) ? withGuides(doc, doc.guides.filter((g) => g.id !== id)) : doc),
  };
}

export function clearGuides(): Command {
  return {
    label: '清除参考线',
    run: (doc) => (doc.guides?.length ? withGuides(doc, []) : doc),
  };
}
