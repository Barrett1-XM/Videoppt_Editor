import type { EffectMeta } from '../../core/effects/types';

/** 联系方式：电话、邮箱、地址和二维码。两种版式：左文右码、居中 */
export const meta: EffectMeta = {
  type: 'contact',
  name: '联系方式',
  category: 'closing',
  description: '结尾留下联系方式和二维码，方便观众扫码。',
  defaultDuration: 6,
  fields: [
    { key: 'title', label: '标题', kind: 'text' },
    {
      key: 'lines', label: '联系方式', kind: 'list', itemLabel: '一行', min: 1, max: 4,
      fields: [
        { key: 'label', label: '名称', kind: 'text' },
        { key: 'value', label: '内容', kind: 'text' },
      ],
    },
    { key: 'qr', label: '二维码', kind: 'image' },
    { key: 'qrLabel', label: '二维码说明', kind: 'text' },
  ],
  defaults: {
    title: '期待与你合作',
    lines: [
      { label: '电话', value: '400-800-2026' },
      { label: '邮箱', value: 'hello@nova.com' },
      { label: '地址', value: '深圳市南山区科技园' },
    ],
    qr: '',
    qrLabel: '扫码添加微信',
  },
  variants: [
    { id: 'side', label: '左文右码', sketch: [
      { x: 0.08, y: 0.2, w: 0.4, h: 0.1, kind: 'title' },
      { x: 0.08, y: 0.4, w: 0.36, h: 0.05, kind: 'text' },
      { x: 0.08, y: 0.52, w: 0.36, h: 0.05, kind: 'text' },
      { x: 0.08, y: 0.64, w: 0.36, h: 0.05, kind: 'text' },
      { x: 0.64, y: 0.24, w: 0.26, h: 0.46, kind: 'image' },
    ] },
    { id: 'center', label: '居中', sketch: [
      { x: 0.3, y: 0.1, w: 0.4, h: 0.09, kind: 'title' },
      { x: 0.42, y: 0.26, w: 0.16, h: 0.28, kind: 'image' },
      { x: 0.1, y: 0.7, w: 0.24, h: 0.05, kind: 'text' },
      { x: 0.38, y: 0.7, w: 0.24, h: 0.05, kind: 'text' },
      { x: 0.66, y: 0.7, w: 0.24, h: 0.05, kind: 'text' },
    ] },
  ],
  elements: [
    { key: 'title', label: '标题', enterAt: 0.2 },
    { key: 'line', label: '联系方式', enterAt: 0.8, list: { field: 'lines', stagger: 0.2 } },
    { key: 'qr', label: '二维码', enterAt: 1.2 },
  ],
};
