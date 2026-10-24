import type { EffectMeta } from '../../core/effects/types';

/** 价格套餐：1～3 档价格或版本。两种版式：卡片、单价大字 */
export const meta: EffectMeta = {
  type: 'pricing',
  name: '价格套餐',
  category: 'data',
  description: '售价、版本或套餐对比，推荐款高亮。',
  defaultDuration: 7,
  fields: [
    { key: 'title', label: '标题', kind: 'text' },
    {
      key: 'plans', label: '套餐', kind: 'list', itemLabel: '套餐', min: 1, max: 3,
      fields: [
        { key: 'name', label: '名称', kind: 'text' },
        { key: 'price', label: '价格', kind: 'text' },
        { key: 'unit', label: '单位', kind: 'text' },
        { key: 'features', label: '包含（每行一条）', kind: 'textarea' },
        { key: 'badge', label: '角标（如"推荐"，可空）', kind: 'text' },
      ],
    },
    { key: 'note', label: '备注', kind: 'text' },
  ],
  defaults: {
    title: '选择你的 NOVA X1',
    plans: [
      { name: '标准版', price: '¥4999', unit: '起', features: '12GB + 256GB\n一英寸大底主摄\n双日续航', badge: '' },
      { name: 'Pro 版', price: '¥5999', unit: '起', features: '16GB + 512GB\n潜望长焦 5 倍\n卫星通信', badge: '推荐' },
      { name: '典藏版', price: '¥7999', unit: '', features: '16GB + 1TB\n钛金属机身\n专属服务', badge: '' },
    ],
    note: '10 月 30 日 全渠道首销',
  },
  variants: [
    { id: 'cards', label: '卡片', sketch: [
      { x: 0.3, y: 0.08, w: 0.4, h: 0.08, kind: 'title' },
      { x: 0.08, y: 0.26, w: 0.26, h: 0.58, kind: 'card' },
      { x: 0.37, y: 0.22, w: 0.26, h: 0.66, kind: 'accent' },
      { x: 0.66, y: 0.26, w: 0.26, h: 0.58, kind: 'card' },
    ] },
    { id: 'hero', label: '单价大字', sketch: [
      { x: 0.06, y: 0.24, w: 0.2, h: 0.06, kind: 'text' },
      { x: 0.06, y: 0.34, w: 0.46, h: 0.26, kind: 'title' },
      { x: 0.06, y: 0.68, w: 0.3, h: 0.05, kind: 'text' },
      { x: 0.62, y: 0.28, w: 0.3, h: 0.44, kind: 'card' },
    ] },
  ],
  elements: [
    { key: 'title', label: '标题', enterAt: 0.2 },
    { key: 'plan', label: '套餐', enterAt: 0.7, list: { field: 'plans', stagger: 0.3 } },
    { key: 'note', label: '备注', enterAt: 2.2 },
  ],
};
