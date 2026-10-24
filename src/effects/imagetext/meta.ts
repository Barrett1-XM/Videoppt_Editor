import type { EffectMeta } from '../../core/effects/types';

/** 图文分栏：一张图配一段话。三种版式：左图右文、右图左文、大图压字卡 */
export const meta: EffectMeta = {
  type: 'imagetext',
  name: '图文分栏',
  category: 'content',
  description: '一张图配标题和一段说明，适合讲一个功能或一个场景。',
  defaultDuration: 7,
  fields: [
    { key: 'tag', label: '小标签', kind: 'text' },
    { key: 'title', label: '标题', kind: 'text' },
    { key: 'body', label: '正文', kind: 'textarea' },
    { key: 'image', label: '图片', kind: 'image' },
  ],
  defaults: {
    tag: '夜景模式',
    title: '把夜晚拍成白天',
    body: '多帧合成与 AI 降噪协同工作，手持也能拍出干净通透的夜景，路灯不再糊成一团。',
    image: '',
  },
  variants: [
    { id: 'left', label: '左图右文', sketch: [
      { x: 0.06, y: 0.14, w: 0.46, h: 0.72, kind: 'image' },
      { x: 0.58, y: 0.3, w: 0.12, h: 0.05, kind: 'accent' },
      { x: 0.58, y: 0.38, w: 0.34, h: 0.1, kind: 'title' },
      { x: 0.58, y: 0.54, w: 0.34, h: 0.14, kind: 'text' },
    ] },
    { id: 'right', label: '右图左文', sketch: [
      { x: 0.48, y: 0.14, w: 0.46, h: 0.72, kind: 'image' },
      { x: 0.06, y: 0.3, w: 0.12, h: 0.05, kind: 'accent' },
      { x: 0.06, y: 0.38, w: 0.34, h: 0.1, kind: 'title' },
      { x: 0.06, y: 0.54, w: 0.34, h: 0.14, kind: 'text' },
    ] },
    { id: 'overlay', label: '大图压字卡', sketch: [
      { x: 0, y: 0, w: 1, h: 1, kind: 'image' },
      { x: 0.06, y: 0.42, w: 0.4, h: 0.46, kind: 'card' },
      { x: 0.09, y: 0.48, w: 0.3, h: 0.08, kind: 'title' },
      { x: 0.09, y: 0.62, w: 0.32, h: 0.12, kind: 'text' },
    ] },
  ],
  elements: [
    { key: 'image', label: '图片', enterAt: 0.2 },
    { key: 'title', label: '标题', enterAt: 0.8 },
    { key: 'body', label: '正文', enterAt: 1.5 },
  ],
};
