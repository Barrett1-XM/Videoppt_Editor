import type { EffectMeta } from '../../core/effects/types';

/** 产品亮相：产品图从深处旋转飞入。三种版式：居中、左图右文、右图左文 */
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
  variants: [
    { id: 'center', label: '居中飞入', sketch: [
      { x: 0.3, y: 0.1, w: 0.4, h: 0.08, kind: 'title' },
      { x: 0.28, y: 0.24, w: 0.44, h: 0.48, kind: 'image' },
      { x: 0.34, y: 0.8, w: 0.32, h: 0.05, kind: 'text' },
    ] },
    { id: 'left', label: '左图右文', sketch: [
      { x: 0.06, y: 0.2, w: 0.5, h: 0.6, kind: 'image' },
      { x: 0.62, y: 0.38, w: 0.32, h: 0.1, kind: 'title' },
      { x: 0.62, y: 0.54, w: 0.26, h: 0.05, kind: 'text' },
    ] },
    { id: 'right', label: '右图左文', sketch: [
      { x: 0.44, y: 0.2, w: 0.5, h: 0.6, kind: 'image' },
      { x: 0.06, y: 0.38, w: 0.32, h: 0.1, kind: 'title' },
      { x: 0.06, y: 0.54, w: 0.26, h: 0.05, kind: 'text' },
    ] },
  ],
  elements: [
    { key: 'title', label: '标题', enterAt: 2.0 },
    { key: 'product', label: '产品图', enterAt: 0.2 },
    { key: 'subtitle', label: '说明', enterAt: 2.8 },
  ],
};
