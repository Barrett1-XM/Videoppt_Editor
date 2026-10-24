import { createPresentation, createSlide } from '../model/factory';
import type { Presentation } from '../model/types';

/** 首次打开时的示例演示 */
export function samplePresentation(): Presentation {
  return createPresentation({
    title: 'NOVA X1 发布会',
    // 每种页面用不同的版式，第一次打开就能看到版式的变化
    slides: [
      createSlide('title'),
      createSlide('reveal'),
      createSlide('imagetext'),
      createSlide('stats'),
      createSlide('bullets', undefined, { variant: 'numbered' }),
      createSlide('compare', undefined, { variant: 'split' }),
      createSlide('quote', undefined, { variant: 'left' }),
      createSlide('outro', undefined, { variant: 'slogan' }),
    ],
  });
}
