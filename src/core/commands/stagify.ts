import type { Command } from './types';
import { normalizeLookId } from '../looks/catalog';
import { stagifySlide, type StagifySuggestion } from '../stagify/stagify';

/**
 * 发布会化（见 core/stagify）：按 id 把选中的页换成建议的智能页面，可以顺便换整份的画面风格。
 * 一次完成、一步撤销。
 */
export function stagifySlides(changes: ReadonlyMap<string, StagifySuggestion>, look?: string): Command {
  const lookId = normalizeLookId(look);
  return {
    label: '发布会化',
    run: (doc) => {
      if (!changes.size && !lookId) return doc;
      const slides = doc.slides.map((s) => {
        const c = changes.get(s.id);
        return c ? stagifySlide(s, c) : s;
      });
      return { ...doc, theme: lookId ? { ...doc.theme, look: lookId } : doc.theme, slides };
    },
  };
}
