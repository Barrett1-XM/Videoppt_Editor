import type { EffectMeta } from '../../core/effects/types';

/** Logo 收尾：四散的光点汇聚到中心，闪光后 Logo 出现，标语淡入 */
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
  elements: [
    { key: 'logo', label: 'Logo', enterAt: 1.6 },
    { key: 'slogan', label: '标语', enterAt: 2.6 },
  ],
};
