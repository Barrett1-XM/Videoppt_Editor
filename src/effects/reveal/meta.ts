import type { EffectMeta } from '../../core/effects/types';

/** 产品亮相：图片卡片从深处旋转飞入，镜头环绕，背后亮起光晕 */
export const meta: EffectMeta = {
  type: 'reveal',
  name: '产品亮相',
  category: 'content',
  description: '产品图从远处旋转飞入，镜头环绕，带地面倒影。',
  defaultDuration: 7,
  fields: [
    { key: 'title', label: '标题', kind: 'text' },
    { key: 'subtitle', label: '说明', kind: 'text' },
    { key: 'image', label: '产品图', kind: 'image' },
  ],
  defaults: { title: '全新 NOVA X1', subtitle: '一体成型航空铝机身 · 仅重 189 克', image: '' },
  elements: [
    { key: 'title', label: '标题', enterAt: 2.0 },
    { key: 'product', label: '产品图', enterAt: 0.2 },
    { key: 'subtitle', label: '说明', enterAt: 2.8 },
  ],
};
