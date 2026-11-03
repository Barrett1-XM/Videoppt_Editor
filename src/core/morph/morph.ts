import type { Presentation, Slide, SlideObject } from '../model/types';
import { plainText } from '../richtext/rich';

/**
 * 平滑切换（类似 PowerPoint 的"平滑"）：前后两页里"同一个"元素，在转场时从上一页的位置、大小、角度
 * 平滑地移到这一页的样子；只在一页里有的元素淡入或淡出。这里是纯规则：怎么认"同一个"、怎么插值。
 *
 * 认同一个元素，按顺序：
 * 1. 名字相同（图层列表里改过名字的元素，名字就是它的身份）；
 * 2. id 相同（复制页面时元素保留 id，所以"复制一页再挪一挪"就是平滑切换的标准做法）；
 * 3. 同一种元素、内容相同（同样的文字、同一张图、同一个图标）。
 * 每个元素最多配一次对；元素被删掉或换成别的种类就不再配对。
 */

export const MORPH_TRANSITION = 'morph';

export interface MorphPair {
  from: string;
  to: string;
}

/** 元素的内容指纹：同一种元素、内容一样时相同；不参与按内容配对的元素返回 null */
function contentKey(o: SlideObject): string | null {
  switch (o.kind) {
    case 'text': return `text:${plainText(o.text).trim()}`;
    case 'shape': return `shape:${o.shape}:${o.text ? plainText(o.text).trim() : ''}`;
    case 'image': return `image:${o.src.length}:${o.src.slice(-64)}`;
    case 'icon': return `icon:${o.icon}`;
    case 'video': return `video:${o.src}`;
    case 'model': return `model:${o.src}`;
    case 'chart': return `chart:${o.chart}:${o.data.categories.join('|')}`;
    case 'diagram': return `diagram:${o.layout}:${o.items.map((i) => i.text).join('|')}`;
    default: return null;
  }
}

export function matchObjects(from: readonly SlideObject[] | undefined, to: readonly SlideObject[] | undefined): MorphPair[] {
  const a = (from ?? []).filter((o) => !o.hidden);
  const b = (to ?? []).filter((o) => !o.hidden);
  const usedA = new Set<string>(), usedB = new Set<string>();
  const pairs: MorphPair[] = [];
  const pair = (x: SlideObject, y: SlideObject) => {
    if (usedA.has(x.id) || usedB.has(y.id) || x.kind !== y.kind) return;
    usedA.add(x.id);
    usedB.add(y.id);
    pairs.push({ from: x.id, to: y.id });
  };
  const rules: ((x: SlideObject, y: SlideObject) => boolean)[] = [
    (x, y) => !!x.name && x.name === y.name,
    (x, y) => x.id === y.id,
    (x, y) => { const k = contentKey(x); return k !== null && k.length > 6 && k === contentKey(y); },
  ];
  for (const rule of rules) for (const y of b) for (const x of a) if (!usedB.has(y.id) && rule(x, y)) pair(x, y);
  return pairs;
}

/** 插值用的框：中心、宽高、角度（度） */
export interface MorphBox {
  x: number;
  y: number;
  w: number;
  h: number;
  rotation: number;
}

/** 两个框之间第 k（0～1）处的框。角度走最短的方向（350° → 10° 转 20°，不是倒转 340°） */
export function lerpBox(a: MorphBox, b: MorphBox, k: number): MorphBox {
  const l = (p: number, q: number) => p + (q - p) * k;
  let d = ((b.rotation - a.rotation) % 360 + 540) % 360 - 180;
  if (d === -180) d = 180;
  return { x: l(a.x, b.x), y: l(a.y, b.y), w: l(a.w, b.w), h: l(a.h, b.h), rotation: a.rotation + d * k };
}

/**
 * 用平滑切换进入的页面：和上一页配上对的元素不再播放自己的入场动画（它们是"移过来"的，不是"飞进来"的），
 * 镜头没有单独设置时固定在标准机位（镜头一动，两页里同一个元素就对不齐了）。
 */
export function morphEntry(prev: Slide | undefined, cur: Slide): Slide {
  if (!prev) return cur;
  const matched = new Set(matchObjects(prev.objects, cur.objects).map((p) => p.to));
  const out: Slide = { ...cur };
  if (!cur.camera) out.camera = { preset: 'static' };
  if (matched.size && cur.objects) {
    out.objects = cur.objects.map((o) => {
      if (!matched.has(o.id) || !o.motion) return o;
      const { motion: _m, ...rest } = o;
      return rest as SlideObject;
    });
  }
  return out;
}

/**
 * 导出 PowerPoint 用：PowerPoint 的平滑切换按名字（"!!" 开头）认同一个元素。
 * 沿着用平滑切换衔接的页面，把配上对的元素连成一串，每串起一个共同的名字。
 * 返回 页 id → (元素 id → 名字)。isMorph(i) 表示第 i 页是不是用平滑切换进入的。
 */
export function morphNames(doc: Presentation, isMorph: (index: number) => boolean): Map<string, Map<string, string>> {
  const names = new Map<string, Map<string, string>>();
  let serial = 0;
  for (let i = 1; i < doc.slides.length; i++) {
    if (!isMorph(i)) continue;
    const prev = doc.slides[i - 1], cur = doc.slides[i];
    const prevNames = names.get(prev.id) ?? new Map<string, string>();
    const curNames = names.get(cur.id) ?? new Map<string, string>();
    for (const p of matchObjects(prev.objects, cur.objects)) {
      let name = prevNames.get(p.from);
      if (!name) {
        name = `!!平滑${++serial}`;
        prevNames.set(p.from, name);
      }
      curNames.set(p.to, name);
    }
    names.set(prev.id, prevNames);
    names.set(cur.id, curNames);
  }
  return names;
}
