import type { EffectMeta } from '../../core/effects/types';

/** 空白页：只有画面风格的背景，内容全部由用户用自由元素（文字、形状、图片、图标）摆 */
export const meta: EffectMeta = {
  type: 'blank',
  name: '空白页',
  category: 'free',
  description: '只有背景的一页，自己插入文字、形状、图片和图标，想怎么排就怎么排。',
  defaultDuration: 5,
  fields: [],
  defaults: {},
  variants: [{ id: 'blank', label: '空白', sketch: [] }],
  elements: [],
};
