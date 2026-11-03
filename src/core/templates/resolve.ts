import type { Presentation, Slide } from '../model/types';
import { MORPH_TRANSITION, morphEntry } from '../morph/morph';
import { TemplateCatalog } from './catalog';
import { applyMaster } from '../master/master';

/**
 * 页面的"实际风格"：模板默认值 + 页面自己的设置（页面优先），再垫上母版（见 core/master）。
 * 渲染、放映、导出都用它；编辑命令只改页面自己的设置，所以换模板时自己改过的地方不会丢。
 * 用"平滑"转场进入的页面，再按上一页处理入场（见 core/morph 的 morphEntry）。
 */
export function styledSlide(doc: Presentation, slide: Slide): Slide {
  const out = applyMaster(doc, templateStyled(doc, slide));
  if (out.transition?.preset !== MORPH_TRANSITION) return out;
  const i = doc.slides.findIndex((s) => s.id === slide.id);
  return i > 0 ? morphEntry(applyMaster(doc, doc.slides[i - 1]), out) : out;
}

function templateStyled(doc: Presentation, slide: Slide): Slide {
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
