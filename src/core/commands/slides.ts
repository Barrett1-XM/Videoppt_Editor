import type { Command } from './types';
import type { Presentation, PropValue, Slide } from '../model/types';
import { cloneSlide, createSlide } from '../model/factory';
import { EffectCatalog } from '../effects/catalog';
import { indexOfSlide } from '../model/queries';

/** 所有"页面"相关的编辑命令。每个函数返回一个 Command，纯数据，可测试。 */

const mapSlide = (doc: Presentation, id: string, fn: (s: Slide) => Slide): Presentation => {
  let changed = false;
  const slides = doc.slides.map((s) => {
    if (s.id !== id) return s;
    const n = fn(s);
    if (n !== s) changed = true;
    return n;
  });
  return changed ? { ...doc, slides } : doc;
};

export function insertSlide(effect: string, afterId: string | null, props?: Slide['props']): Command {
  const slide = createSlide(effect, props);
  return {
    label: '添加页面',
    run: (doc) => {
      const i = indexOfSlide(doc, afterId);
      const at = i < 0 ? doc.slides.length : i + 1;
      return { ...doc, slides: [...doc.slides.slice(0, at), slide, ...doc.slides.slice(at)] };
    },
    select: () => slide.id,
  };
}

export function duplicateSlide(id: string): Command {
  let newId: string | null = null;
  return {
    label: '复制页面',
    run: (doc) => {
      const i = indexOfSlide(doc, id);
      if (i < 0) return doc;
      const copy = cloneSlide(doc.slides[i]);
      newId = copy.id;
      return { ...doc, slides: [...doc.slides.slice(0, i + 1), copy, ...doc.slides.slice(i + 1)] };
    },
    select: () => newId,
  };
}

export function removeSlide(id: string): Command {
  return {
    label: '删除页面',
    run: (doc) => {
      if (doc.slides.length <= 1) return doc; // 至少保留一页
      const slides = doc.slides.filter((s) => s.id !== id);
      return slides.length === doc.slides.length ? doc : { ...doc, slides };
    },
    select: (after, before) => {
      const i = indexOfSlide(before, id);
      return after.slides[Math.min(i, after.slides.length - 1)]?.id ?? null;
    },
  };
}

/** 把页面移动到第 toIndex 位 */
export function moveSlide(id: string, toIndex: number): Command {
  return {
    label: '移动页面',
    run: (doc) => {
      const from = indexOfSlide(doc, id);
      const to = Math.max(0, Math.min(doc.slides.length - 1, toIndex));
      if (from < 0 || from === to) return doc;
      const slides = [...doc.slides];
      const [m] = slides.splice(from, 1);
      slides.splice(to, 0, m);
      return { ...doc, slides };
    },
    select: () => id,
  };
}

export function setSlideProp(id: string, key: string, value: PropValue): Command {
  return {
    label: '修改内容',
    mergeKey: `prop:${id}:${key}`,
    run: (doc) => mapSlide(doc, id, (s) => (s.props[key] === value ? s : { ...s, props: { ...s.props, [key]: value } })),
  };
}

export function setSlideDuration(id: string, duration: number): Command {
  return {
    label: '修改时长',
    mergeKey: `duration:${id}`,
    run: (doc) => mapSlide(doc, id, (s) => (s.duration === duration ? s : { ...s, duration })),
  };
}

/** 换效果：保留同名字段（如标题），图片字段不跨效果保留，其余用新效果默认值 */
export function changeSlideEffect(id: string, effect: string): Command {
  return {
    label: '更换效果',
    run: (doc) =>
      mapSlide(doc, id, (s) => {
        if (s.effect === effect) return s;
        const meta = EffectCatalog.require(effect);
        const props = { ...meta.defaults };
        const imageKeys = new Set(meta.fields.filter((f) => f.kind === 'image').map((f) => f.key));
        for (const k of Object.keys(props)) if (k in s.props && !imageKeys.has(k)) props[k] = s.props[k];
        return { ...s, effect, props, duration: meta.defaultDuration };
      }),
  };
}
