import type { EffectMeta } from '../../core/effects/types';

/** 时间线：3～6 个里程碑。三种版式：横线、上下交错、竖排 */
export const meta: EffectMeta = {
  type: 'timeline',
  name: '时间线',
  category: 'content',
  description: '发展历程或路线图：3～6 个里程碑沿光线依次亮起。',
  defaultDuration: 8,
  fields: [
    { key: 'title', label: '标题', kind: 'text' },
    {
      key: 'milestones', label: '节点', kind: 'list', itemLabel: '节点', min: 3, max: 6,
      fields: [
        { key: 'date', label: '时间', kind: 'text' },
        { key: 'text', label: '事件', kind: 'text' },
      ],
    },
  ],
  defaults: {
    title: '一路走来',
    milestones: [
      { date: '2023', text: '团队成立' },
      { date: '2024', text: '首款产品上线' },
      { date: '2025', text: '用户突破百万' },
      { date: '2026', text: '走向全球' },
    ],
  },
  variants: [
    { id: 'line', label: '横线', sketch: [
      { x: 0.3, y: 0.1, w: 0.4, h: 0.08, kind: 'title' },
      { x: 0.06, y: 0.53, w: 0.88, h: 0.008, kind: 'accent' },
      { x: 0.1, y: 0.4, w: 0.12, h: 0.07, kind: 'title' },
      { x: 0.35, y: 0.4, w: 0.12, h: 0.07, kind: 'title' },
      { x: 0.6, y: 0.4, w: 0.12, h: 0.07, kind: 'title' },
      { x: 0.1, y: 0.6, w: 0.14, h: 0.04, kind: 'text' },
      { x: 0.35, y: 0.6, w: 0.14, h: 0.04, kind: 'text' },
      { x: 0.6, y: 0.6, w: 0.14, h: 0.04, kind: 'text' },
    ] },
    { id: 'zigzag', label: '上下交错', sketch: [
      { x: 0.3, y: 0.08, w: 0.4, h: 0.08, kind: 'title' },
      { x: 0.06, y: 0.55, w: 0.88, h: 0.008, kind: 'accent' },
      { x: 0.08, y: 0.3, w: 0.16, h: 0.14, kind: 'card' },
      { x: 0.32, y: 0.64, w: 0.16, h: 0.14, kind: 'card' },
      { x: 0.56, y: 0.3, w: 0.16, h: 0.14, kind: 'card' },
      { x: 0.78, y: 0.64, w: 0.16, h: 0.14, kind: 'card' },
    ] },
    { id: 'vertical', label: '竖排', sketch: [
      { x: 0.06, y: 0.38, w: 0.3, h: 0.1, kind: 'title' },
      { x: 0.48, y: 0.14, w: 0.006, h: 0.72, kind: 'accent' },
      { x: 0.52, y: 0.16, w: 0.1, h: 0.06, kind: 'title' },
      { x: 0.66, y: 0.16, w: 0.24, h: 0.06, kind: 'text' },
      { x: 0.52, y: 0.38, w: 0.1, h: 0.06, kind: 'title' },
      { x: 0.66, y: 0.38, w: 0.24, h: 0.06, kind: 'text' },
      { x: 0.52, y: 0.6, w: 0.1, h: 0.06, kind: 'title' },
      { x: 0.66, y: 0.6, w: 0.24, h: 0.06, kind: 'text' },
    ] },
  ],
  elements: [
    { key: 'title', label: '标题', enterAt: 0.2 },
    { key: 'm', label: '节点', enterAt: 1.0, list: { field: 'milestones', stagger: 0.65 } },
  ],
};
