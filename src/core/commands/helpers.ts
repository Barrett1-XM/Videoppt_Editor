import type { Presentation, Slide, SlideObject } from '../model/types';
import { routeConnectors } from '../objects/connector';
import { isMasterSlideId, mapMaster } from '../master/master';

/** 命令共用的小工具。都保持"没变化就返回原对象"，这样空操作不会进撤销历史。 */

/**
 * 修改一页；fn 返回原对象表示没变化。
 * id 是母版（MASTER_SLIDE_ID）时改的是母版：母版视图里的插入、拖动、对齐……都经过这里写回母版。
 */
export function mapSlide(doc: Presentation, id: string, fn: (s: Slide) => Slide): Presentation {
  if (isMasterSlideId(id)) return mapMaster(doc, fn);
  let changed = false;
  const slides = doc.slides.map((s) => {
    if (s.id !== id) return s;
    const n = fn(s);
    if (n !== s) changed = true;
    return n;
  });
  return changed ? { ...doc, slides } : doc;
}

/** 修改若干页（ids 里的页）；fn 返回原对象表示没变化 */
export function mapSlides(doc: Presentation, ids: readonly string[], fn: (s: Slide) => Slide): Presentation {
  if (ids.some(isMasterSlideId)) doc = mapMaster(doc, fn);
  const want = new Set(ids);
  let changed = false;
  const slides = doc.slides.map((s) => {
    if (!want.has(s.id)) return s;
    const n = fn(s);
    if (n !== s) changed = true;
    return n;
  });
  return changed ? { ...doc, slides } : doc;
}

/** 页面上"可选的风格设置"字段：缺省即使用效果或模板的默认值 */
export type SlideStyleField = 'elements' | 'motions' | 'camera' | 'transition' | 'background';

/** 换掉一页的某项风格设置（undefined = 恢复默认，字段直接去掉，不留空对象） */
export function withSlideMap<K extends SlideStyleField>(s: Slide, field: K, value: Slide[K]): Slide {
  if (value === s[field]) return s;
  const next = { ...s };
  if (value) next[field] = value;
  else delete next[field];
  return next;
}

/**
 * 换掉一页的自由元素；空数组 = 去掉字段。和原来完全一样时返回原页面。
 * 所有改自由元素的命令都经过这里，所以在这里重新摆连接线：形状怎么动，接在上面的线都跟着走。
 */
export function withObjects(s: Slide, list: SlideObject[]): Slide {
  const objects = routeConnectors(list);
  const before = s.objects ?? [];
  if (objects.length === before.length && objects.every((o, i) => o === before[i])) return s;
  const next = { ...s };
  if (objects.length) next.objects = objects;
  else delete next.objects;
  return next;
}
