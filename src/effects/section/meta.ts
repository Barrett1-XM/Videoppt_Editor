import type { EffectMeta } from '../../core/effects/types';

/** 章节页：「01 年度回顾」这类分隔页。三种版式：大编号、居中、左侧色块 */
export const meta: EffectMeta = {
  type: 'section',
  name: '章节页',
  category: 'opening',
  description: '分隔不同部分：章节编号、章节名和一句说明。',
  defaultDuration: 4,
  fields: [
    { key: 'number', label: '编号', kind: 'text' },
    { key: 'title', label: '章节名', kind: 'text' },
    { key: 'subtitle', label: '说明', kind: 'text' },
  ],
  defaults: { number: '01', title: '年度回顾', subtitle: '这一年，我们做成了哪些事' },
  variants: [
    { id: 'number', label: '大编号', sketch: [
      { x: 0.08, y: 0.22, w: 0.34, h: 0.5, kind: 'accent' },
      { x: 0.48, y: 0.38, w: 0.4, h: 0.12, kind: 'title' },
      { x: 0.48, y: 0.56, w: 0.3, h: 0.05, kind: 'text' },
    ] },
    { id: 'center', label: '居中', sketch: [
      { x: 0.44, y: 0.2, w: 0.12, h: 0.12, kind: 'accent' },
      { x: 0.25, y: 0.42, w: 0.5, h: 0.14, kind: 'title' },
      { x: 0.33, y: 0.64, w: 0.34, h: 0.05, kind: 'text' },
    ] },
    { id: 'band', label: '左侧色块', sketch: [
      { x: 0, y: 0, w: 0.34, h: 1, kind: 'accent' },
      { x: 0.08, y: 0.4, w: 0.18, h: 0.2, kind: 'title' },
      { x: 0.42, y: 0.38, w: 0.46, h: 0.12, kind: 'title' },
      { x: 0.42, y: 0.56, w: 0.32, h: 0.05, kind: 'text' },
    ] },
  ],
  elements: [
    { key: 'number', label: '编号', enterAt: 0.2 },
    { key: 'title', label: '章节名', enterAt: 0.6 },
    { key: 'subtitle', label: '说明', enterAt: 1.3 },
  ],
};
