import type { IconObject, ImageObject, LineObject, ModelObject, ShapeObject, SlideObject, TextObject, VideoObject } from '../model/types';
import { createId } from '../model/ids';
import { STAGE } from '../layout/stage';
import { normalizeObject } from './normalize';
import { defaultRadius } from './shapes';
import { richFromPlain } from '../richtext/rich';
import { remapAttachment } from './connector';

/**
 * 新建自由元素。缺省都放在画面中心；具体样式是"插入后马上好看"的样子，用户再改。
 * 颜色尽量用风格颜色（主题色、标题色……），换画面风格时插入的东西会跟着变。
 */

export type TextPreset = 'title' | 'subtitle' | 'body' | 'caption';

export const TEXT_PRESETS: readonly { id: TextPreset; label: string; sample: string }[] = [
  { id: 'title', label: '标题', sample: '添加标题' },
  { id: 'subtitle', label: '副标题', sample: '添加副标题' },
  { id: 'body', label: '正文', sample: '在这里输入正文' },
  { id: 'caption', label: '注释', sample: '注释文字' },
];

export function createText(preset: TextPreset = 'body', text?: string): TextObject {
  const sample = TEXT_PRESETS.find((p) => p.id === preset)!.sample;
  const base = { id: createId(), kind: 'text' as const, x: 0, y: 0, text: richFromPlain(text ?? sample) };
  switch (preset) {
    case 'title': return { ...base, w: 7.2, style: { font: 'heading', size: 0.62, color: 'heading', align: 'center' } };
    case 'subtitle': return { ...base, w: 6, style: { size: 0.34, color: 'muted', align: 'center' } };
    case 'caption': return { ...base, w: 3.6, style: { size: 0.17, color: 'muted' } };
    default: return { ...base, w: 5, style: { size: 0.24 } };
  }
}

export function createShape(shape: string): ShapeObject {
  const square = ['ellipse', 'triangle', 'right-triangle', 'diamond', 'pentagon', 'hexagon', 'octagon', 'star', 'star-4', 'plus', 'heart', 'ring'].includes(shape);
  const w = square ? 2 : shape === 'arrow-right' || shape === 'arrow-double' || shape === 'chevron' ? 2.8 : 3;
  const h = square ? 2 : shape === 'bubble' ? 2 : 1.6;
  const o: ShapeObject = { id: createId(), kind: 'shape', shape, x: 0, y: 0, w, h };
  if (shape === 'round-rect') o.radius = Math.round(defaultRadius(w, h) * 1000) / 1000;
  return o;
}

export type LinePreset = 'line' | 'arrow' | 'double-arrow' | 'dashed';

export const LINE_PRESETS: readonly { id: LinePreset; label: string }[] = [
  { id: 'line', label: '直线' },
  { id: 'arrow', label: '单箭头' },
  { id: 'double-arrow', label: '双箭头' },
  { id: 'dashed', label: '虚线' },
];

export function createLine(preset: LinePreset = 'line'): LineObject {
  const o: LineObject = { id: createId(), kind: 'line', x: 0, y: 0, w: 3.2, stroke: { color: 'heading', width: 0.04 } };
  if (preset === 'arrow' || preset === 'double-arrow') o.end = 'arrow';
  if (preset === 'double-arrow') o.start = 'arrow';
  if (preset === 'dashed') o.stroke = { ...o.stroke, dash: 'dash' };
  return o;
}

/** 插入图片：按原图比例，最长边不超过画面的一半 */
export function createImage(src: string, naturalWidth: number, naturalHeight: number): ImageObject {
  const aspect = naturalWidth > 0 && naturalHeight > 0 ? naturalWidth / naturalHeight : 16 / 9;
  const maxW = STAGE.w * 0.5, maxH = STAGE.h * 0.6;
  const w = Math.min(maxW, maxH * aspect);
  const r = (v: number) => Math.round(v * 1000) / 1000;
  return { id: createId(), kind: 'image', src, x: 0, y: 0, w: r(w), h: r(w / aspect) };
}

/** 插入视频：按视频比例，比图片大一些（最长边不超过画面的 60%） */
export function createVideo(src: string, length: number, naturalWidth: number, naturalHeight: number, poster?: string): VideoObject {
  const aspect = naturalWidth > 0 && naturalHeight > 0 ? naturalWidth / naturalHeight : 16 / 9;
  const maxW = STAGE.w * 0.6, maxH = STAGE.h * 0.7;
  const w = Math.min(maxW, maxH * aspect);
  const r = (v: number) => Math.round(v * 1000) / 1000;
  const o: VideoObject = { id: createId(), kind: 'video', src, x: 0, y: 0, w: r(w), h: r(w / aspect), length: r(length), radius: 0.12 };
  if (poster) o.poster = poster;
  return o;
}

/** 插入 3D 模型（src 为空 = 示意产品），慢慢自转 */
export function createModel(src = ''): ModelObject {
  return { id: createId(), kind: 'model', src, x: 0, y: 0, w: 4, h: 3.6, spin: 20 };
}

export function createIcon(icon: string): IconObject {
  return { id: createId(), kind: 'icon', icon, x: 0, y: 0, w: 1.2, h: 1.2 };
}

/**
 * 复制一组元素（复制粘贴、再制）：换新 id，组合换成新的组合 id（副本和原件不是同一组），整体平移 offset。
 * 连接线接的元素一起复制了的，接到副本上；没一起复制的那一端断开。
 * 结果经过规范化，可以直接放进文档。
 */
export function cloneObjects(objects: readonly SlideObject[], offset: [number, number] = [0, 0]): SlideObject[] {
  const groups = new Map<string, string>();
  const ids = new Map(objects.map((o) => [o.id, createId()]));
  const out: SlideObject[] = [];
  for (const o of objects) {
    const copy = structuredClone(o) as SlideObject;
    copy.id = ids.get(o.id)!;
    if (copy.kind === 'line') {
      copy.from = remapAttachment(copy.from, ids);
      copy.to = remapAttachment(copy.to, ids);
    }
    copy.x = o.x + offset[0];
    copy.y = o.y + offset[1];
    if (o.group) {
      if (!groups.has(o.group)) groups.set(o.group, createId());
      copy.group = groups.get(o.group);
    }
    const n = normalizeObject(copy);
    if (n) out.push(n);
  }
  return out;
}
