import { createPresentation, createSlide } from '../model/factory';
import type { Presentation } from '../model/types';

/** 首次打开时的示例演示 */
export function samplePresentation(): Presentation {
  return createPresentation({
    title: 'NOVA X1 发布会',
    slides: ['title', 'reveal', 'number', 'bullets', 'compare', 'outro'].map((t) => createSlide(t)),
  });
}
