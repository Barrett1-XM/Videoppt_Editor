import type { Command } from './types';
import type { Presentation } from '../model/types';
import { normalizePace } from '../motion/motion';

export function setTitle(title: string): Command {
  return { label: '修改标题', mergeKey: 'title', run: (doc) => (doc.title === title ? doc : { ...doc, title }) };
}

export function setAccent(accent: string): Command {
  return {
    label: '修改主题色',
    mergeKey: 'accent',
    run: (doc) => (doc.theme.accent === accent ? doc : { ...doc, theme: { ...doc.theme, accent } }),
  };
}

/** 整体节奏（所有动画的速度倍数），拖动滑块时连续修改合并为一步撤销 */
export function setPace(pace: number): Command {
  return {
    label: '修改节奏',
    mergeKey: 'pace',
    run: (doc) => {
      const next = normalizePace(pace);
      if (next === doc.theme.pace) return doc;
      const { pace: _old, ...theme } = doc.theme;
      return { ...doc, theme: next === undefined ? theme : { ...theme, pace: next } };
    },
  };
}

/** 整份替换（打开文件、从大纲生成）。也进历史，可以撤销回去。 */
export function replaceDocument(next: Presentation, label = '替换文档'): Command {
  return { label, run: () => next, select: (after) => after.slides[0]?.id ?? null };
}
