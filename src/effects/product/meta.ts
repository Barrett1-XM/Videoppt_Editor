import type { EffectMeta } from '../../core/effects/types';

/** 3D 产品：上传 .glb 模型，棚拍光下转台展示。三种版式：居中、左物右文、右物左文 */
export const meta: EffectMeta = {
  type: 'product',
  name: '3D 产品',
  category: 'content',
  description: '上传产品的 3D 模型（.glb），自动配好棚拍灯光、反射和地面阴影，旋转升起后在转台上慢慢转动。',
  defaultDuration: 8,
  fields: [
    { key: 'title', label: '标题', kind: 'text' },
    { key: 'subtitle', label: '说明', kind: 'text' },
    { key: 'model', label: '3D 模型（.glb）', kind: 'model' },
    { key: 'spin', label: '展示方式', kind: 'select', options: [{ value: 'turntable', label: '转台慢转' }, { value: 'still', label: '停在侧面' }] },
  ],
  defaults: { title: 'Nova 智能音箱', subtitle: '360° 环绕声 · 一句话控制全屋', model: '', spin: 'turntable' },
  variants: [
    { id: 'center', label: '居中', sketch: [
      { x: 0.3, y: 0.08, w: 0.4, h: 0.08, kind: 'title' },
      { x: 0.36, y: 0.2, w: 0.28, h: 0.04, kind: 'text' },
      { x: 0.38, y: 0.32, w: 0.24, h: 0.58, kind: 'image' },
    ] },
    { id: 'left', label: '左物右文', sketch: [
      { x: 0.1, y: 0.16, w: 0.36, h: 0.7, kind: 'image' },
      { x: 0.56, y: 0.38, w: 0.34, h: 0.1, kind: 'title' },
      { x: 0.56, y: 0.54, w: 0.26, h: 0.05, kind: 'text' },
    ] },
    { id: 'right', label: '右物左文', sketch: [
      { x: 0.54, y: 0.16, w: 0.36, h: 0.7, kind: 'image' },
      { x: 0.08, y: 0.38, w: 0.34, h: 0.1, kind: 'title' },
      { x: 0.08, y: 0.54, w: 0.26, h: 0.05, kind: 'text' },
    ] },
  ],
  elements: [
    { key: 'title', label: '标题', enterAt: 1.8 },
    { key: 'subtitle', label: '说明', enterAt: 2.6 },
    { key: 'product', label: '产品', enterAt: 0.2 },
  ],
};
