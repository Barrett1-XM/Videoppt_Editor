import type { EffectMeta } from '../../core/effects/types';

/** 发布会大字：一句话就是主角。三种版式：扫光大字、遮罩揭示、产品压字 */
export const meta: EffectMeta = {
  type: 'headline',
  name: '发布会大字',
  category: 'opening',
  description: '满屏大字配一道扫光，或者从一条光线后面升起；也可以让产品压在大字前面，发布会最常见的那一页。',
  defaultDuration: 6,
  fields: [
    { key: 'kicker', label: '小标', kind: 'text' },
    { key: 'title', label: '大字', kind: 'textarea' },
    { key: 'subtitle', label: '说明', kind: 'text' },
    { key: 'image', label: '产品图（透明底 PNG 最好）', kind: 'image', variants: ['product'] },
  ],
  defaults: { kicker: '2026 秋季发布会', title: '快，不止一点', subtitle: '全新 N1 芯片 · 性能提升 40%', image: '' },
  variants: [
    { id: 'sweep', label: '扫光大字', sketch: [
      { x: 0.4, y: 0.24, w: 0.2, h: 0.04, kind: 'accent' },
      { x: 0.12, y: 0.36, w: 0.76, h: 0.22, kind: 'title' },
      { x: 0.3, y: 0.68, w: 0.4, h: 0.05, kind: 'text' },
    ] },
    { id: 'mask', label: '遮罩揭示', sketch: [
      { x: 0.4, y: 0.24, w: 0.2, h: 0.04, kind: 'text' },
      { x: 0.14, y: 0.34, w: 0.72, h: 0.2, kind: 'title' },
      { x: 0.1, y: 0.57, w: 0.8, h: 0.01, kind: 'accent' },
      { x: 0.3, y: 0.66, w: 0.4, h: 0.05, kind: 'text' },
    ] },
    { id: 'product', label: '产品压字', sketch: [
      { x: 0.06, y: 0.16, w: 0.88, h: 0.34, kind: 'title' },
      { x: 0.38, y: 0.3, w: 0.24, h: 0.56, kind: 'image' },
      { x: 0.3, y: 0.9, w: 0.4, h: 0.04, kind: 'text' },
    ] },
  ],
  elements: [
    { key: 'kicker', label: '小标', enterAt: 0.3 },
    { key: 'title', label: '大字', enterAt: 0.6 },
    { key: 'subtitle', label: '说明', enterAt: 2.2 },
    { key: 'product', label: '产品', enterAt: 1.0, variants: ['product'] },
  ],
};
