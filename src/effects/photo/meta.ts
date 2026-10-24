import type { EffectMeta } from '../../core/effects/types';

/** 全屏大图：一张照片铺满画面，镜头缓慢推近。三种版式：底部字幕、居中大字、留白画框 */
export const meta: EffectMeta = {
  type: 'photo',
  name: '全屏大图',
  category: 'content',
  description: '氛围图、现场照片铺满画面，镜头缓缓推近，配一句话。',
  defaultDuration: 6,
  fields: [
    { key: 'image', label: '图片', kind: 'image' },
    { key: 'title', label: '标题', kind: 'text' },
    { key: 'caption', label: '说明', kind: 'text' },
  ],
  defaults: { image: '', title: '每一帧，都值得被记住', caption: '用户实拍 · 冰岛 · 凌晨两点的极光' },
  variants: [
    { id: 'caption', label: '底部字幕', sketch: [
      { x: 0, y: 0, w: 1, h: 1, kind: 'image' },
      { x: 0.06, y: 0.7, w: 0.5, h: 0.1, kind: 'title' },
      { x: 0.06, y: 0.83, w: 0.3, h: 0.04, kind: 'text' },
    ] },
    { id: 'center', label: '居中大字', sketch: [
      { x: 0, y: 0, w: 1, h: 1, kind: 'image' },
      { x: 0.16, y: 0.42, w: 0.68, h: 0.14, kind: 'title' },
      { x: 0.34, y: 0.62, w: 0.32, h: 0.04, kind: 'text' },
    ] },
    { id: 'frame', label: '留白画框', sketch: [
      { x: 0.1, y: 0.08, w: 0.8, h: 0.68, kind: 'image' },
      { x: 0.1, y: 0.82, w: 0.42, h: 0.07, kind: 'title' },
      { x: 0.62, y: 0.84, w: 0.28, h: 0.04, kind: 'text' },
    ] },
  ],
  elements: [
    { key: 'title', label: '标题', enterAt: 1.0 },
    { key: 'caption', label: '说明', enterAt: 1.8 },
  ],
};
