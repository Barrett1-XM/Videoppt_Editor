import type { EffectMeta } from '../../core/effects/types';

/** 设备样机：手机、平板、笔记本的 3D 样机，屏幕里放自己的截图。四种版式：居中、左机右文、右机左文、电脑加手机 */
export const meta: EffectMeta = {
  type: 'device',
  name: '设备样机',
  category: 'content',
  description: '手机、平板或笔记本的 3D 样机从下方转入，屏幕亮起、玻璃扫过反光，放 App、网站、软件的截图。',
  defaultDuration: 7,
  fields: [
    { key: 'title', label: '标题', kind: 'text' },
    { key: 'subtitle', label: '说明', kind: 'text' },
    {
      key: 'device', label: '设备', kind: 'select', variants: ['center', 'left', 'right'],
      options: [{ value: 'phone', label: '手机' }, { value: 'tablet', label: '平板' }, { value: 'laptop', label: '笔记本' }],
    },
    { key: 'finish', label: '机身颜色', kind: 'select', options: [{ value: 'graphite', label: '深空灰' }, { value: 'silver', label: '银色' }] },
    { key: 'screen', label: '屏幕截图', kind: 'image' },
    { key: 'screen2', label: '手机截图', kind: 'image', variants: ['duo'] },
  ],
  defaults: { title: '全新 Nova App', subtitle: '一个应用，管好你的全部工作', device: 'phone', finish: 'graphite', screen: '', screen2: '' },
  variants: [
    { id: 'center', label: '居中', sketch: [
      { x: 0.3, y: 0.08, w: 0.4, h: 0.08, kind: 'title' },
      { x: 0.36, y: 0.2, w: 0.08, h: 0.04, kind: 'text' },
      { x: 0.42, y: 0.3, w: 0.16, h: 0.62, kind: 'image' },
    ] },
    { id: 'left', label: '左机右文', sketch: [
      { x: 0.14, y: 0.12, w: 0.2, h: 0.76, kind: 'image' },
      { x: 0.56, y: 0.38, w: 0.34, h: 0.1, kind: 'title' },
      { x: 0.56, y: 0.54, w: 0.26, h: 0.05, kind: 'text' },
    ] },
    { id: 'right', label: '右机左文', sketch: [
      { x: 0.66, y: 0.12, w: 0.2, h: 0.76, kind: 'image' },
      { x: 0.08, y: 0.38, w: 0.34, h: 0.1, kind: 'title' },
      { x: 0.08, y: 0.54, w: 0.26, h: 0.05, kind: 'text' },
    ] },
    { id: 'duo', label: '电脑加手机', sketch: [
      { x: 0.3, y: 0.06, w: 0.4, h: 0.08, kind: 'title' },
      { x: 0.16, y: 0.3, w: 0.56, h: 0.6, kind: 'image' },
      { x: 0.68, y: 0.48, w: 0.14, h: 0.44, kind: 'image' },
    ] },
  ],
  elements: [
    { key: 'title', label: '标题', enterAt: 1.6 },
    { key: 'subtitle', label: '说明', enterAt: 2.4 },
    { key: 'device', label: '设备', enterAt: 0.2 },
    { key: 'phone', label: '手机', enterAt: 1.0, variants: ['duo'] },
  ],
};
