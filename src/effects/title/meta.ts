import type { EffectMeta } from '../../core/effects/types';

/** 黑场大字：粒子缓缓飘动，标题逐字升起，扫光划过，副标题淡入 */
export const meta: EffectMeta = {
  type: 'title',
  name: '黑场大字',
  category: 'opening',
  description: '开场。黑场中标题逐字升起，一道光扫过。',
  defaultDuration: 6,
  fields: [
    { key: 'title', label: '标题', kind: 'text' },
    { key: 'subtitle', label: '副标题', kind: 'text' },
  ],
  defaults: { title: '重新定义影像', subtitle: 'NOVA X1 · 2026 秋季发布会' },
  elements: [
    { key: 'title', label: '标题', enterAt: 0.4 },
    { key: 'divider', label: '装饰线', enterAt: 1.3 },
    { key: 'subtitle', label: '副标题', enterAt: 1.9 },
  ],
};
