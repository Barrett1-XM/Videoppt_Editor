import { EffectCatalog } from '../effects/catalog';
import type { Presentation, Slide, SlideProps } from './types';
import { SCHEMA_VERSION } from './types';
import { createId } from './ids';

export const DEFAULT_ACCENT = '#3d8bff';

export function createSlide(effect: string, props: SlideProps = {}): Slide {
  const meta = EffectCatalog.require(effect);
  return { id: createId(), effect, duration: meta.defaultDuration, props: { ...meta.defaults, ...props } };
}

export function createPresentation(init: Partial<Omit<Presentation, 'schemaVersion'>> = {}): Presentation {
  return {
    schemaVersion: SCHEMA_VERSION,
    id: init.id ?? createId(),
    title: init.title ?? '未命名演示',
    theme: init.theme ?? { accent: DEFAULT_ACCENT },
    slides: init.slides ?? [],
  };
}

/** 复制一页（新 ID） */
export function cloneSlide(s: Slide): Slide {
  const copy: Slide = { ...s, id: createId(), props: { ...s.props } };
  if (s.elements) copy.elements = Object.fromEntries(Object.entries(s.elements).map(([k, l]) => [k, { ...l }]));
  if (s.motions) copy.motions = Object.fromEntries(Object.entries(s.motions).map(([k, m]) => [k, { ...m }]));
  return copy;
}
