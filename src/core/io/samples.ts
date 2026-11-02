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

/** 空白演示：一页标题页，标题和副标题是占位文字，其他从头开始做 */
export function blankPresentation(): Presentation {
  return createPresentation({
    title: '未命名演示',
    slides: [createSlide('title', { title: '演示标题', subtitle: '副标题 · 日期' })],
  });
}
