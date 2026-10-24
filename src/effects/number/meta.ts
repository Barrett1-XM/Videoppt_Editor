import type { EffectMeta } from '../../core/effects/types';

/** 数字滚动：一个关键数字从 0 滚到目标值。三种版式：居中、左数字右说明、超大数字 */
export const meta: EffectMeta = {
  type: 'number',
  name: '数字滚动',
  category: 'data',
  description: '一个关键数字从 0 滚动到目标值，配光环。',
  defaultDuration: 6,
  fields: [
    { key: 'prefix', label: '前缀', kind: 'text' },
    { key: 'value', label: '数值', kind: 'number', step: 1 },
    { key: 'decimals', label: '小数位', kind: 'number', min: 0, max: 3, step: 1 },
    { key: 'unit', label: '单位', kind: 'text' },
    { key: 'caption', label: '说明', kind: 'text' },
  ],
  defaults: { prefix: '', value: 48, decimals: 0, unit: '小时', caption: '超长续航，一次充电用两天' },
  variants: [
    { id: 'center', label: '居中', sketch: [
      { x: 0.26, y: 0.28, w: 0.48, h: 0.3, kind: 'title' },
      { x: 0.32, y: 0.7, w: 0.36, h: 0.05, kind: 'text' },
    ] },
    { id: 'side', label: '左数字右说明', sketch: [
      { x: 0.06, y: 0.3, w: 0.48, h: 0.34, kind: 'title' },
      { x: 0.6, y: 0.3, w: 0.006, h: 0.34, kind: 'accent' },
      { x: 0.64, y: 0.4, w: 0.28, h: 0.06, kind: 'text' },
      { x: 0.64, y: 0.5, w: 0.22, h: 0.06, kind: 'text' },
    ] },
    { id: 'giant', label: '超大数字', sketch: [
      { x: 0.04, y: 0.12, w: 0.92, h: 0.6, kind: 'title' },
      { x: 0.06, y: 0.8, w: 0.4, h: 0.05, kind: 'text' },
    ] },
  ],
  elements: [
    { key: 'number', label: '数字', enterAt: 0.2 },
    { key: 'caption', label: '说明', enterAt: 2.2 },
  ],
};
