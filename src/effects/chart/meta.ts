import type { EffectMeta } from '../../core/effects/types';

export const CHART_TYPES = [
  { value: 'bar', label: '柱状图' },
  { value: 'line', label: '折线图' },
  { value: 'ring', label: '环形图' },
] as const;

/** 图表：柱状、折线或环形，最多 6 个数据，带生长动画和数值 */
export const meta: EffectMeta = {
  type: 'chart',
  name: '图表',
  category: 'data',
  description: '增长曲线、业务构成：柱状图、折线图或环形图，最多 6 个数据。',
  defaultDuration: 7,
  fields: [
    { key: 'title', label: '标题', kind: 'text' },
    { key: 'chartType', label: '图表类型', kind: 'select', options: CHART_TYPES },
    { key: 'labels', label: '名称（用逗号分隔）', kind: 'text' },
    { key: 'values', label: '数值（用逗号分隔）', kind: 'text' },
    { key: 'unit', label: '单位', kind: 'text' },
  ],
  defaults: { title: '营收增长', chartType: 'bar', labels: '2021, 2022, 2023, 2024, 2025', values: '12, 28, 46, 80, 132', unit: '万' },
  elements: [
    { key: 'title', label: '标题', enterAt: 0.2 },
    { key: 'chart', label: '图表', enterAt: 0.6 },
  ],
};
