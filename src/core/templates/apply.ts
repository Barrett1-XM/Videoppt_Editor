import type { Presentation } from '../model/types';
import { createPresentation, createSlide } from '../model/factory';
import { isAssetRef } from '../music/catalog';
import { cloneObjects } from '../objects/factory';
import { normalizeNotes } from '../model/notes';
import type { TemplateDef } from './types';

/** 用模板新建一份演示：模板的主题、节奏、音乐、页码页脚和示例页面（自由元素换成新的 id） */
export function presentationFromTemplate(t: TemplateDef): Presentation {
  const slides = t.slides.map((s) => {
    const slide = createSlide(s.effect, s.props, { variant: s.variant, look: s.look });
    if (s.duration) slide.duration = s.duration;
    const objects = s.objects?.length ? cloneObjects(s.objects) : [];
    if (objects.length) slide.objects = objects;
    const notes = normalizeNotes(s.notes);
    if (notes) slide.notes = notes;
    return slide;
  });
  const first = t.slides[0]?.props?.title;
  return createPresentation({
    title: typeof first === 'string' && first ? first : t.name,
    theme: { ...t.theme },
    slides,
    templateId: t.id,
    music: t.music && { ...t.music },
    footer: t.footer && { ...t.footer },
  });
}

/**
 * 换模板：页面内容和页面上自己改过的设置（布局、动画、镜头、转场）全部保留，
 * 只换模板提供的默认风格、主题色、节奏和音乐。用户自己上传的音乐不会被换掉，页码页脚也保留演示自己的。
 */
export function applyTemplate(doc: Presentation, t: TemplateDef): Presentation {
  const { music: _music, ...rest } = doc;
  const keepOwnMusic = !!doc.music && isAssetRef(doc.music.src);
  const music = keepOwnMusic ? doc.music : t.music && { ...t.music };
  return { ...rest, templateId: t.id, theme: { ...t.theme }, ...(music ? { music } : {}) };
}
