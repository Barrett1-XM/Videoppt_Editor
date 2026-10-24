import type { EffectMeta } from '../../core/effects/types';

/** 标题页：开场大字。四种版式：居中、靠左、上下分割、背景大图 */
export const meta: EffectMeta = {
  type: 'title',
  name: '标题页',
  category: 'opening',
  description: '开场。标题逐字升起，一道光扫过，副标题淡入。',
  defaultDuration: 6,
  fields: [
    { key: 'title', label: '标题', kind: 'text' },
    { key: 'subtitle', label: '副标题', kind: 'text' },
    { key: 'image', label: '背景图', kind: 'image', variants: ['image'] },
  ],
  defaults: { title: '重新定义影像', subtitle: 'NOVA X1 · 2026 秋季发布会', image: '' },
  variants: [
    { id: 'center', label: '居中大字', sketch: [
      { x: 0.18, y: 0.38, w: 0.64, h: 0.14, kind: 'title' },
      { x: 0.42, y: 0.57, w: 0.16, h: 0.012, kind: 'accent' },
      { x: 0.32, y: 0.63, w: 0.36, h: 0.05, kind: 'text' },
    ] },
    { id: 'left', label: '靠左大字', sketch: [
      { x: 0.08, y: 0.3, w: 0.012, h: 0.38, kind: 'accent' },
      { x: 0.12, y: 0.3, w: 0.56, h: 0.13, kind: 'title' },
      { x: 0.12, y: 0.46, w: 0.4, h: 0.13, kind: 'title' },
      { x: 0.12, y: 0.63, w: 0.34, h: 0.05, kind: 'text' },
    ] },
    { id: 'split', label: '上下分割', sketch: [
      { x: 0.08, y: 0.3, w: 0.7, h: 0.18, kind: 'title' },
      { x: 0.08, y: 0.58, w: 0.84, h: 0.008, kind: 'accent' },
      { x: 0.56, y: 0.66, w: 0.36, h: 0.05, kind: 'text' },
    ] },
    { id: 'image', label: '背景大图', sketch: [
      { x: 0, y: 0, w: 1, h: 1, kind: 'image' },
      { x: 0.08, y: 0.56, w: 0.6, h: 0.14, kind: 'title' },
      { x: 0.08, y: 0.75, w: 0.34, h: 0.05, kind: 'text' },
    ] },
  ],
  elements: [
    { key: 'title', label: '标题', enterAt: 0.4 },
    { key: 'divider', label: '装饰线', enterAt: 1.3 },
    { key: 'subtitle', label: '副标题', enterAt: 1.9 },
  ],
};
