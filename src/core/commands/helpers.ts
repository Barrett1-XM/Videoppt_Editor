import type { Presentation, Slide } from '../model/types';

/** 命令共用的小工具。都保持"没变化就返回原对象"，这样空操作不会进撤销历史。 */

/** 修改一页；fn 返回原对象表示没变化 */
export function mapSlide(doc: Presentation, id: string, fn: (s: Slide) => Slide): Presentation {
  let changed = false;
  const slides = doc.slides.map((s) => {
    if (s.id !== id) return s;
    const n = fn(s);
    if (n !== s) changed = true;
    return n;
  });
  return changed ? { ...doc, slides } : doc;
}

/** 换掉一页的元素布局表或入场动画表（undefined = 全部恢复默认，字段直接去掉，不留空对象） */
export function withSlideMap<K extends 'elements' | 'motions'>(s: Slide, field: K, value: Slide[K]): Slide {
  if (value === s[field]) return s;
  const next = { ...s };
  if (value) next[field] = value;
  else delete next[field];
  return next;
}
