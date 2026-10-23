import type { EffectMeta } from '../../core/effects/types';

/** 对比：两根 3D 柱子先后升起，新一代发光，最后弹出倍数 */
export const meta: EffectMeta = {
  type: 'compare',
  name: '对比',
  category: 'data',
  description: '新旧两代的数据对比，柱子升起，倍数弹出。',
  defaultDuration: 7,
  fields: [
    { key: 'title', label: '标题', kind: 'text' },
    { key: 'leftLabel', label: '左侧名称', kind: 'text' },
    { key: 'leftValue', label: '左侧数值', kind: 'number' },
    { key: 'rightLabel', label: '右侧名称', kind: 'text' },
    { key: 'rightValue', label: '右侧数值', kind: 'number' },
    { key: 'unit', label: '单位', kind: 'text' },
  ],
  defaults: { title: '影像性能', leftLabel: '上一代', leftValue: 40, rightLabel: 'NOVA X1', rightValue: 100, unit: '分' },
  elements: [
    { key: 'title', label: '标题', enterAt: 0.2 },
    { key: 'chart', label: '对比图', enterAt: 0.6 },
  ],
};
