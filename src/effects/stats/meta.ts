import type { EffectMeta } from '../../core/effects/types';

/** 数据组：2～4 个数字一起滚动。三种版式：并排、卡片、列表 */
export const meta: EffectMeta = {
  type: 'stats',
  name: '数据组',
  category: 'data',
  description: '2～4 个关键数字同时滚动，适合"一年成绩单"。',
  defaultDuration: 6,
  fields: [
    { key: 'title', label: '标题', kind: 'text' },
    {
      key: 'items', label: '数字', kind: 'list', itemLabel: '数字', min: 2, max: 4,
      fields: [
        { key: 'prefix', label: '前缀', kind: 'text' },
        { key: 'value', label: '数值', kind: 'number' },
        { key: 'decimals', label: '小数位', kind: 'number', min: 0, max: 3, step: 1 },
        { key: 'unit', label: '单位', kind: 'text' },
        { key: 'label', label: '说明', kind: 'text' },
      ],
    },
  ],
  defaults: {
    title: '这一年',
    items: [
      { prefix: '', value: 320, decimals: 0, unit: '万', label: '累计用户' },
      { prefix: '', value: 98.6, decimals: 1, unit: '%', label: '好评率' },
      { prefix: '', value: 46, decimals: 0, unit: '城', label: '覆盖城市' },
    ],
  },
  variants: [
    { id: 'row', label: '并排', sketch: [
      { x: 0.3, y: 0.1, w: 0.4, h: 0.08, kind: 'title' },
      { x: 0.08, y: 0.38, w: 0.24, h: 0.16, kind: 'title' },
      { x: 0.38, y: 0.38, w: 0.24, h: 0.16, kind: 'title' },
      { x: 0.68, y: 0.38, w: 0.24, h: 0.16, kind: 'title' },
      { x: 0.12, y: 0.6, w: 0.16, h: 0.04, kind: 'text' },
      { x: 0.42, y: 0.6, w: 0.16, h: 0.04, kind: 'text' },
      { x: 0.72, y: 0.6, w: 0.16, h: 0.04, kind: 'text' },
    ] },
    { id: 'cards', label: '卡片', sketch: [
      { x: 0.3, y: 0.1, w: 0.4, h: 0.08, kind: 'title' },
      { x: 0.08, y: 0.3, w: 0.26, h: 0.5, kind: 'card' },
      { x: 0.37, y: 0.3, w: 0.26, h: 0.5, kind: 'card' },
      { x: 0.66, y: 0.3, w: 0.26, h: 0.5, kind: 'card' },
    ] },
    { id: 'list', label: '列表', sketch: [
      { x: 0.06, y: 0.4, w: 0.3, h: 0.1, kind: 'title' },
      { x: 0.46, y: 0.16, w: 0.3, h: 0.14, kind: 'title' },
      { x: 0.78, y: 0.2, w: 0.14, h: 0.05, kind: 'text' },
      { x: 0.46, y: 0.42, w: 0.3, h: 0.14, kind: 'title' },
      { x: 0.78, y: 0.46, w: 0.14, h: 0.05, kind: 'text' },
      { x: 0.46, y: 0.68, w: 0.3, h: 0.14, kind: 'title' },
      { x: 0.78, y: 0.72, w: 0.14, h: 0.05, kind: 'text' },
    ] },
  ],
  elements: [
    { key: 'title', label: '标题', enterAt: 0.2 },
    { key: 'stat', label: '数字', enterAt: 0.6, list: { field: 'items', stagger: 0.25 } },
  ],
};
