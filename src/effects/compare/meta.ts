import type { EffectMeta } from '../../core/effects/types';

/** 对比：两方的数据对比。两种版式：3D 柱子、左右对半 */
export const meta: EffectMeta = {
  type: 'compare',
  name: '对比',
  category: 'data',
  description: '新旧两代或我们和对手的数据对比，最后弹出倍数。',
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
  variants: [
    { id: 'bars', label: '3D 柱子', sketch: [
      { x: 0.3, y: 0.1, w: 0.4, h: 0.08, kind: 'title' },
      { x: 0.3, y: 0.5, w: 0.12, h: 0.3, kind: 'card' },
      { x: 0.56, y: 0.26, w: 0.12, h: 0.54, kind: 'accent' },
      { x: 0.72, y: 0.4, w: 0.12, h: 0.1, kind: 'title' },
    ] },
    { id: 'split', label: '左右对半', sketch: [
      { x: 0.3, y: 0.1, w: 0.4, h: 0.08, kind: 'title' },
      { x: 0.08, y: 0.34, w: 0.34, h: 0.2, kind: 'text' },
      { x: 0.49, y: 0.28, w: 0.02, h: 0.56, kind: 'accent' },
      { x: 0.58, y: 0.34, w: 0.34, h: 0.2, kind: 'title' },
      { x: 0.12, y: 0.62, w: 0.26, h: 0.05, kind: 'text' },
      { x: 0.62, y: 0.62, w: 0.26, h: 0.05, kind: 'text' },
    ] },
  ],
  elements: [
    { key: 'title', label: '标题', enterAt: 0.2 },
    { key: 'chart', label: '对比图', enterAt: 0.6 },
  ],
};
