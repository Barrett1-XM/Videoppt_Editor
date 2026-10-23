import type { EffectMeta } from '../../core/effects/types';

/** 团队：三位成员的头像依次升起，光环描边，姓名和职位淡入 */
export const meta: EffectMeta = {
  type: 'team',
  name: '团队',
  category: 'content',
  description: '介绍三位核心成员：头像、姓名、职位。',
  defaultDuration: 7,
  fields: [
    { key: 'title', label: '标题', kind: 'text' },
    { key: 'photo1', label: '成员 1 头像', kind: 'image' },
    { key: 'name1', label: '成员 1 姓名', kind: 'text' },
    { key: 'role1', label: '成员 1 职位', kind: 'text' },
    { key: 'photo2', label: '成员 2 头像', kind: 'image' },
    { key: 'name2', label: '成员 2 姓名', kind: 'text' },
    { key: 'role2', label: '成员 2 职位', kind: 'text' },
    { key: 'photo3', label: '成员 3 头像', kind: 'image' },
    { key: 'name3', label: '成员 3 姓名', kind: 'text' },
    { key: 'role3', label: '成员 3 职位', kind: 'text' },
  ],
  defaults: {
    title: '核心团队',
    photo1: '', name1: '林一舟', role1: '创始人 · CEO',
    photo2: '', name2: '陈思远', role2: '联合创始人 · CTO',
    photo3: '', name3: '王若溪', role3: '设计负责人',
  },
  elements: [
    { key: 'title', label: '标题', enterAt: 0.2 },
    { key: 'member1', label: '成员 1', enterAt: 0.7 },
    { key: 'member2', label: '成员 2', enterAt: 1.0 },
    { key: 'member3', label: '成员 3', enterAt: 1.3 },
  ],
};
