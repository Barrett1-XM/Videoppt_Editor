import type { EffectMeta } from '../../core/effects/types';

/** 要点三连：三张玻璃卡片依次从纵深飞入并翻转摆正 */
export const meta: EffectMeta = {
  type: 'bullets',
  name: '要点三连',
  category: 'content',
  description: '三个卖点，玻璃卡片依次从纵深飞入。',
  defaultDuration: 7,
  fields: [
    { key: 'title', label: '标题', kind: 'text' },
    { key: 'h1', label: '要点 1', kind: 'text' },
    { key: 'd1', label: '要点 1 描述', kind: 'textarea' },
    { key: 'h2', label: '要点 2', kind: 'text' },
    { key: 'd2', label: '要点 2 描述', kind: 'textarea' },
    { key: 'h3', label: '要点 3', kind: 'text' },
    { key: 'd3', label: '要点 3 描述', kind: 'textarea' },
  ],
  defaults: {
    title: '三大突破',
    h1: '一英寸大底', d1: '进光量提升 2.3 倍，夜景也能拍出细节。',
    h2: '自研影像芯片', d2: '每秒 40 万亿次运算，实时处理 4K 视频。',
    h3: '双日续航', d3: '新一代硅碳电池，轻度使用两天一充。',
  },
  elements: [
    { key: 'title', label: '标题', enterAt: 0.2 },
    { key: 'card1', label: '要点卡片 1', enterAt: 0.7 },
    { key: 'card2', label: '要点卡片 2', enterAt: 1.05 },
    { key: 'card3', label: '要点卡片 3', enterAt: 1.4 },
  ],
};
