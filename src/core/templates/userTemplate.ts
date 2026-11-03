import type { Presentation } from '../model/types';
import { cloneSlide } from '../model/factory';
import { createId } from '../model/ids';
import { normalizePresentation } from '../model/validate';

/**
 * 我的模板：用户把做好的演示存成模板，以后新建时从它开始。
 *
 * 模板就是一份完整的演示（页面、风格、品牌、母版、页脚、音乐……），只是用的时候换上新的 id，
 * 新演示和模板互不影响。演讲备注可以选择不带（模板里通常不该有上一次的讲稿）。
 */

/** 模板名最多这么多字 */
export const USER_TEMPLATE_NAME_MAX = 40;

export interface UserTemplateOptions {
  /** 保留演讲备注（缺省不保留） */
  keepNotes?: boolean;
}

export function normalizeTemplateName(name: string, fallback = '我的模板'): string {
  const clean = Array.from(name.replace(/\s+/g, ' ').trim()).slice(0, USER_TEMPLATE_NAME_MAX).join('');
  return clean || fallback;
}

/** 存成模板之前的样子：去掉备注（除非要保留） */
export function templateOfDeck(doc: Presentation, o: UserTemplateOptions = {}): Presentation {
  if (o.keepNotes) return doc;
  const slides = doc.slides.map((s) => {
    if (!s.notes) return s;
    const { notes: _n, ...rest } = s;
    return rest;
  });
  return { ...doc, slides };
}

/**
 * 用模板新建一份演示：演示和每一页都换上新 id，分节跟着换；模板里的其余设置原样带过来。
 * 结果经过规范化，可以直接放进编辑器。
 */
export function deckFromUserTemplate(template: Presentation, title?: string): Presentation {
  const ids = new Map<string, string>();
  const slides = template.slides.map((s) => {
    const copy = cloneSlide(s);
    ids.set(s.id, copy.id);
    return copy;
  });
  const doc: Presentation = { ...structuredClone(template), id: createId(), slides };
  if (title) doc.title = title;
  if (template.sections) doc.sections = template.sections.map((x) => ({ ...x, id: createId(), start: ids.get(x.start) ?? x.start }));
  return normalizePresentation(doc);
}
