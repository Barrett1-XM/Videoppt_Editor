import type { EffectMeta } from '../../core/effects/types';

/** 数字滚动：大数字从 0 滚到目标值，光环旋转，结论文字淡入 */
export const meta: EffectMeta = {
  type: 'number',
  name: '数字滚动',
  category: 'data',
  description: '关键数字从 0 滚动到目标值，配光环。',
  defaultDuration: 6,
  fields: [
    { key: 'prefix', label: '前缀', kind: 'text' },
    { key: 'value', label: '数值', kind: 'number', step: 1 },
    { key: 'decimals', label: '小数位', kind: 'number', min: 0, max: 3, step: 1 },
    { key: 'unit', label: '单位', kind: 'text' },
    { key: 'caption', label: '说明', kind: 'text' },
  ],
  defaults: { prefix: '', value: 48, decimals: 0, unit: '小时', caption: '超长续航，一次充电用两天' },
  elements: [
    { key: 'number', label: '数字', enterAt: 0.2 },
    { key: 'caption', label: '说明', enterAt: 2.2 },
  ],
};
