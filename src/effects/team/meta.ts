import type { EffectMeta } from '../../core/effects/types';

/** 团队：1～6 位成员的头像、姓名、职位。两种版式：圆头像一排、照片卡片 */
export const meta: EffectMeta = {
  type: 'team',
  name: '团队',
  category: 'content',
  description: '介绍 1～6 位核心成员：头像、姓名、职位。',
  defaultDuration: 7,
  fields: [
    { key: 'title', label: '标题', kind: 'text' },
    {
      key: 'members', label: '成员', kind: 'list', itemLabel: '成员', min: 1, max: 6,
      fields: [
        { key: 'photo', label: '头像', kind: 'image' },
        { key: 'name', label: '姓名', kind: 'text' },
        { key: 'role', label: '职位', kind: 'text' },
      ],
    },
  ],
  defaults: {
    title: '核心团队',
    members: [
      { photo: '', name: '林一舟', role: '创始人 · CEO' },
      { photo: '', name: '陈思远', role: '联合创始人 · CTO' },
      { photo: '', name: '王若溪', role: '设计负责人' },
    ],
  },
  variants: [
    { id: 'row', label: '圆头像一排', sketch: [
      { x: 0.3, y: 0.1, w: 0.4, h: 0.08, kind: 'title' },
      { x: 0.15, y: 0.32, w: 0.14, h: 0.25, kind: 'image' },
      { x: 0.43, y: 0.32, w: 0.14, h: 0.25, kind: 'image' },
      { x: 0.71, y: 0.32, w: 0.14, h: 0.25, kind: 'image' },
      { x: 0.14, y: 0.64, w: 0.16, h: 0.05, kind: 'text' },
      { x: 0.42, y: 0.64, w: 0.16, h: 0.05, kind: 'text' },
      { x: 0.7, y: 0.64, w: 0.16, h: 0.05, kind: 'text' },
    ] },
    { id: 'cards', label: '照片卡片', sketch: [
      { x: 0.3, y: 0.1, w: 0.4, h: 0.08, kind: 'title' },
      { x: 0.1, y: 0.26, w: 0.25, h: 0.62, kind: 'card' },
      { x: 0.375, y: 0.26, w: 0.25, h: 0.62, kind: 'card' },
      { x: 0.65, y: 0.26, w: 0.25, h: 0.62, kind: 'card' },
      { x: 0.12, y: 0.28, w: 0.21, h: 0.4, kind: 'image' },
      { x: 0.395, y: 0.28, w: 0.21, h: 0.4, kind: 'image' },
      { x: 0.67, y: 0.28, w: 0.21, h: 0.4, kind: 'image' },
    ] },
  ],
  elements: [
    { key: 'title', label: '标题', enterAt: 0.2 },
    { key: 'member', label: '成员', enterAt: 0.7, list: { field: 'members', stagger: 0.3 } },
  ],
};
