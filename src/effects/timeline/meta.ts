import type { EffectMeta } from '../../core/effects/types';

/** 时间线：一道光从左向右划过，四个里程碑依次亮起 */
export const meta: EffectMeta = {
  type: 'timeline',
  name: '时间线',
  category: 'content',
  description: '发展历程或路线图：四个里程碑沿光线依次亮起。',
  defaultDuration: 8,
  fields: [
    { key: 'title', label: '标题', kind: 'text' },
    { key: 'date1', label: '节点 1 时间', kind: 'text' },
    { key: 'text1', label: '节点 1 事件', kind: 'text' },
    { key: 'date2', label: '节点 2 时间', kind: 'text' },
    { key: 'text2', label: '节点 2 事件', kind: 'text' },
    { key: 'date3', label: '节点 3 时间', kind: 'text' },
    { key: 'text3', label: '节点 3 事件', kind: 'text' },
    { key: 'date4', label: '节点 4 时间', kind: 'text' },
    { key: 'text4', label: '节点 4 事件', kind: 'text' },
  ],
  defaults: {
    title: '一路走来',
    date1: '2023', text1: '团队成立',
    date2: '2024', text2: '首款产品上线',
    date3: '2025', text3: '用户突破百万',
    date4: '2026', text4: '走向全球',
  },
  elements: [
    { key: 'title', label: '标题', enterAt: 0.2 },
    { key: 'm1', label: '节点 1', enterAt: 1.0 },
    { key: 'm2', label: '节点 2', enterAt: 1.7 },
    { key: 'm3', label: '节点 3', enterAt: 2.3 },
    { key: 'm4', label: '节点 4', enterAt: 3.0 },
  ],
};
