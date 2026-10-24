import type { EffectMeta } from '../../core/effects/types';

/** 要点：2～5 个卖点、理由或计划。四种版式：竖卡、横条、左标题右列表、大编号 */
export const meta: EffectMeta = {
  type: 'bullets',
  name: '要点',
  category: 'content',
  description: '2～5 个卖点或理由，依次飞入。',
  defaultDuration: 7,
  fields: [
    { key: 'title', label: '标题', kind: 'text' },
    {
      key: 'items', label: '要点', kind: 'list', itemLabel: '要点', min: 2, max: 5,
      fields: [
        { key: 'head', label: '小标题', kind: 'text' },
        { key: 'desc', label: '描述', kind: 'textarea' },
      ],
    },
  ],
  defaults: {
    title: '三大突破',
    items: [
      { head: '一英寸大底', desc: '进光量提升 2.3 倍，夜景也能拍出细节。' },
      { head: '自研影像芯片', desc: '每秒 40 万亿次运算，实时处理 4K 视频。' },
      { head: '双日续航', desc: '新一代硅碳电池，轻度使用两天一充。' },
    ],
  },
  variants: [
    { id: 'cards', label: '竖卡', sketch: [
      { x: 0.3, y: 0.1, w: 0.4, h: 0.08, kind: 'title' },
      { x: 0.1, y: 0.28, w: 0.25, h: 0.58, kind: 'card' },
      { x: 0.375, y: 0.28, w: 0.25, h: 0.58, kind: 'card' },
      { x: 0.65, y: 0.28, w: 0.25, h: 0.58, kind: 'card' },
    ] },
    { id: 'rows', label: '横条', sketch: [
      { x: 0.3, y: 0.1, w: 0.4, h: 0.08, kind: 'title' },
      { x: 0.1, y: 0.28, w: 0.8, h: 0.16, kind: 'card' },
      { x: 0.1, y: 0.48, w: 0.8, h: 0.16, kind: 'card' },
      { x: 0.1, y: 0.68, w: 0.8, h: 0.16, kind: 'card' },
    ] },
    { id: 'split', label: '左标题右列表', sketch: [
      { x: 0.08, y: 0.36, w: 0.3, h: 0.1, kind: 'title' },
      { x: 0.08, y: 0.5, w: 0.2, h: 0.1, kind: 'title' },
      { x: 0.48, y: 0.2, w: 0.05, h: 0.06, kind: 'accent' },
      { x: 0.56, y: 0.2, w: 0.36, h: 0.1, kind: 'text' },
      { x: 0.48, y: 0.44, w: 0.05, h: 0.06, kind: 'accent' },
      { x: 0.56, y: 0.44, w: 0.36, h: 0.1, kind: 'text' },
      { x: 0.48, y: 0.68, w: 0.05, h: 0.06, kind: 'accent' },
      { x: 0.56, y: 0.68, w: 0.36, h: 0.1, kind: 'text' },
    ] },
    { id: 'numbered', label: '大编号', sketch: [
      { x: 0.3, y: 0.1, w: 0.4, h: 0.08, kind: 'title' },
      { x: 0.1, y: 0.32, w: 0.14, h: 0.16, kind: 'accent' },
      { x: 0.1, y: 0.54, w: 0.22, h: 0.12, kind: 'text' },
      { x: 0.39, y: 0.32, w: 0.14, h: 0.16, kind: 'accent' },
      { x: 0.39, y: 0.54, w: 0.22, h: 0.12, kind: 'text' },
      { x: 0.68, y: 0.32, w: 0.14, h: 0.16, kind: 'accent' },
      { x: 0.68, y: 0.54, w: 0.22, h: 0.12, kind: 'text' },
    ] },
  ],
  elements: [
    { key: 'title', label: '标题', enterAt: 0.2 },
    { key: 'card', label: '要点', enterAt: 0.7, list: { field: 'items', stagger: 0.35 } },
  ],
};
