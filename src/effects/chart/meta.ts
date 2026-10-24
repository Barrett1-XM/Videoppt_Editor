import type { EffectMeta } from '../../core/effects/types';

export const CHART_TYPES = [
  { value: 'bar', label: '柱状图' },
  { value: 'line', label: '折线图' },
  { value: 'ring', label: '环形图' },
] as const;

/** 图表：柱状、折线或环形，2～6 个数据。两种版式：满屏、左图右结论 */
export const meta: EffectMeta = {
  type: 'chart',
  name: '图表',
  category: 'data',
  description: '增长曲线、业务构成：柱状图、折线图或环形图，2～6 个数据。',
  defaultDuration: 7,
  fields: [
    { key: 'title', label: '标题', kind: 'text' },
    { key: 'chartType', label: '图表类型', kind: 'select', options: CHART_TYPES },
    {
      key: 'data', label: '数据', kind: 'list', itemLabel: '数据', min: 2, max: 6,
      fields: [
        { key: 'label', label: '名称', kind: 'text' },
        { key: 'value', label: '数值', kind: 'number', min: 0 },
      ],
    },
    { key: 'unit', label: '单位', kind: 'text' },
    { key: 'note', label: '结论', kind: 'textarea', variants: ['side'] },
  ],
  defaults: {
    title: '营收增长',
    chartType: 'bar',
    data: [
      { label: '2021', value: 12 }, { label: '2022', value: 28 }, { label: '2023', value: 46 },
      { label: '2024', value: 80 }, { label: '2025', value: 132 },
    ],
    unit: '万',
    note: '五年增长 11 倍，2025 年营收突破 132 万。',
  },
  variants: [
    { id: 'full', label: '满屏', sketch: [
      { x: 0.3, y: 0.1, w: 0.4, h: 0.08, kind: 'title' },
      { x: 0.14, y: 0.56, w: 0.08, h: 0.24, kind: 'card' },
      { x: 0.3, y: 0.46, w: 0.08, h: 0.34, kind: 'card' },
      { x: 0.46, y: 0.38, w: 0.08, h: 0.42, kind: 'card' },
      { x: 0.62, y: 0.3, w: 0.08, h: 0.5, kind: 'card' },
      { x: 0.78, y: 0.22, w: 0.08, h: 0.58, kind: 'accent' },
    ] },
    { id: 'side', label: '左图右结论', sketch: [
      { x: 0.06, y: 0.1, w: 0.4, h: 0.08, kind: 'title' },
      { x: 0.08, y: 0.56, w: 0.07, h: 0.26, kind: 'card' },
      { x: 0.2, y: 0.46, w: 0.07, h: 0.36, kind: 'card' },
      { x: 0.32, y: 0.36, w: 0.07, h: 0.46, kind: 'card' },
      { x: 0.44, y: 0.26, w: 0.07, h: 0.56, kind: 'accent' },
      { x: 0.62, y: 0.36, w: 0.3, h: 0.1, kind: 'title' },
      { x: 0.62, y: 0.52, w: 0.3, h: 0.12, kind: 'text' },
    ] },
  ],
  elements: [
    { key: 'title', label: '标题', enterAt: 0.2 },
    { key: 'chart', label: '图表', enterAt: 0.6 },
    { key: 'note', label: '结论', enterAt: 2.4, variants: ['side'] },
  ],
};
