import { EffectCatalog } from '../effects/catalog';
import { normalizeProps } from '../effects/props';
import { normalizeLookId } from '../looks/catalog';
import type { Presentation, Slide, SlideProps } from './types';
import { SCHEMA_VERSION } from './types';
import { createId } from './ids';

export const DEFAULT_ACCENT = '#3d8bff';

/** 新建一页：缺的内容用效果的默认值补；variant、look 不填 = 默认版式、跟随整份风格 */
export function createSlide(effect: string, props: SlideProps = {}, o: { variant?: string; look?: string } = {}): Slide {
  const meta = EffectCatalog.require(effect);
  const slide: Slide = { id: createId(), effect, duration: meta.defaultDuration, props: normalizeProps(meta, props) };
  if (o.variant && o.variant !== meta.variants[0].id && meta.variants.some((v) => v.id === o.variant)) slide.variant = o.variant;
  const look = normalizeLookId(o.look);
  if (look) slide.look = look;
  return slide;
}

export function createPresentation(init: Partial<Omit<Presentation, 'schemaVersion'>> = {}): Presentation {
  return {
    schemaVersion: SCHEMA_VERSION,
    id: init.id ?? createId(),
    title: init.title ?? '未命名演示',
    theme: init.theme ?? { accent: DEFAULT_ACCENT },
    slides: init.slides ?? [],
    ...(init.templateId ? { templateId: init.templateId } : {}),
    ...(init.music ? { music: init.music } : {}),
    ...(init.footer ? { footer: init.footer } : {}),
    ...(init.aspect ? { aspect: init.aspect } : {}),
  };
}

/** 复制一页（新 ID）。整页深拷贝，副本和原页互不影响 */
export function cloneSlide(s: Slide): Slide {
  return { ...structuredClone(s), id: createId() };
}
