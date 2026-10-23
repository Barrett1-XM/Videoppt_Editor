import type { Presentation, Slide } from '../model/types';
import { TemplateCatalog } from './catalog';

/**
 * 页面的"实际风格"：模板默认值 + 页面自己的设置（页面优先）。
 * 渲染、放映、导出都用它；编辑命令只改页面自己的设置，所以换模板时自己改过的地方不会丢。
 */
export function styledSlide(doc: Presentation, slide: Slide): Slide {
  const style = TemplateCatalog.get(doc.templateId)?.styles[slide.effect];
  if (!style) return slide;
  const out: Slide = { ...slide };
  const camera = slide.camera ?? style.camera;
  if (camera) out.camera = camera;
  const transition = slide.transition ?? style.transition;
  if (transition) out.transition = transition;
  if (style.motions) out.motions = { ...style.motions, ...slide.motions };
  return out;
}
