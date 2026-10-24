import type { EffectMeta } from '../../core/effects/types';

/** 金句：一句话、用户评价、名人名言。三种版式：居中、靠左大引号、配人像 */
export const meta: EffectMeta = {
  type: 'quote',
  name: '金句',
  category: 'content',
  description: '一句有分量的话或一条用户评价，逐字浮现。',
  defaultDuration: 6,
  fields: [
    { key: 'quote', label: '金句', kind: 'textarea' },
    { key: 'author', label: '出处', kind: 'text' },
    { key: 'role', label: '身份', kind: 'text' },
    { key: 'photo', label: '人像', kind: 'image', variants: ['portrait'] },
  ],
  defaults: { quote: '好的产品，是让人忘记它的存在。', author: '林一舟', role: '创始人 · CEO', photo: '' },
  variants: [
    { id: 'center', label: '居中', sketch: [
      { x: 0.46, y: 0.16, w: 0.08, h: 0.12, kind: 'accent' },
      { x: 0.16, y: 0.36, w: 0.68, h: 0.12, kind: 'title' },
      { x: 0.26, y: 0.5, w: 0.48, h: 0.12, kind: 'title' },
      { x: 0.38, y: 0.72, w: 0.24, h: 0.05, kind: 'text' },
    ] },
    { id: 'left', label: '靠左大引号', sketch: [
      { x: 0.06, y: 0.12, w: 0.16, h: 0.24, kind: 'accent' },
      { x: 0.08, y: 0.4, w: 0.7, h: 0.12, kind: 'title' },
      { x: 0.08, y: 0.54, w: 0.5, h: 0.12, kind: 'title' },
      { x: 0.08, y: 0.76, w: 0.24, h: 0.05, kind: 'text' },
    ] },
    { id: 'portrait', label: '配人像', sketch: [
      { x: 0.06, y: 0.16, w: 0.32, h: 0.68, kind: 'image' },
      { x: 0.46, y: 0.34, w: 0.46, h: 0.11, kind: 'title' },
      { x: 0.46, y: 0.47, w: 0.36, h: 0.11, kind: 'title' },
      { x: 0.46, y: 0.68, w: 0.22, h: 0.05, kind: 'text' },
    ] },
  ],
  elements: [
    { key: 'photo', label: '人像', enterAt: 0.2, variants: ['portrait'] },
    { key: 'quote', label: '金句', enterAt: 0.5 },
    { key: 'author', label: '出处', enterAt: 2.2 },
  ],
};
