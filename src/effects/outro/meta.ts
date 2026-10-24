import type { EffectMeta } from '../../core/effects/types';

/** Logo 收尾：光点汇聚成 Logo，标语淡入。两种版式：居中 Logo、大标语 */
export const meta: EffectMeta = {
  type: 'outro',
  name: 'Logo 收尾',
  category: 'closing',
  description: '结尾。光点汇聚成 Logo，标语淡入。',
  defaultDuration: 6,
  fields: [
    { key: 'brand', label: '品牌名（无 Logo 图时显示）', kind: 'text' },
    { key: 'logo', label: 'Logo 图（透明 PNG 最佳）', kind: 'image' },
    { key: 'slogan', label: '标语', kind: 'text' },
  ],
  defaults: { brand: 'NOVA', logo: '', slogan: '未来，此刻开始' },
  variants: [
    { id: 'center', label: '居中 Logo', sketch: [
      { x: 0.36, y: 0.3, w: 0.28, h: 0.22, kind: 'image' },
      { x: 0.34, y: 0.62, w: 0.32, h: 0.06, kind: 'text' },
    ] },
    { id: 'slogan', label: '大标语', sketch: [
      { x: 0.12, y: 0.34, w: 0.76, h: 0.16, kind: 'title' },
      { x: 0.44, y: 0.66, w: 0.12, h: 0.1, kind: 'image' },
    ] },
  ],
  elements: [
    { key: 'logo', label: 'Logo', enterAt: 1.6 },
    { key: 'slogan', label: '标语', enterAt: 2.6 },
  ],
};
