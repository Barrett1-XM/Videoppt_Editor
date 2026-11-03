import type { Command } from './types';
import { MORPH_TRANSITION } from '../morph/morph';
import type { PropValue, Slide } from '../model/types';
import { cloneSlide, createSlide } from '../model/factory';
import { normalizeProps } from '../effects/props';
import { EffectCatalog } from '../effects/catalog';
import { resolveVariant } from '../effects/types';
import { normalizeLookId } from '../looks/catalog';
import { indexOfSlide } from '../model/queries';
import { normalizeNotes } from '../model/notes';
import { mapSlide, withSlideMap } from './helpers';

/** 所有"页面"相关的编辑命令。每个函数返回一个 Command，纯数据，可测试。 */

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

/**
 * 插入别处来的若干页（导入 PowerPoint 时加到当前演示后面），放在 afterId 后面（null = 最后），选中插进来的第一页。
 * 页面原样插入：id 由调用方保证不重复（导入时都是新生成的）。
 */
export function insertSlides(slides: readonly Slide[], afterId: string | null, label = '插入页面'): Command {
  return {
    label,
    run: (doc) => {
      if (!slides.length) return doc;
      const i = indexOfSlide(doc, afterId);
      const at = i < 0 ? doc.slides.length : i + 1;
      return { ...doc, slides: [...doc.slides.slice(0, at), ...slides, ...doc.slides.slice(at)] };
    },
    select: () => slides[0]?.id ?? null,
  };
}

/** 整页换成 next（按 id 对应）：拆成自由元素这类一次改动整页内容的操作用 */
export function replaceSlide(next: Slide, label = '修改页面'): Command {
  return {
    label,
    run: (doc) => {
      const i = indexOfSlide(doc, next.id);
      if (i < 0) return doc;
      const slides = [...doc.slides];
      slides[i] = next;
      return { ...doc, slides };
    },
  };
}

/**
 * 复制一页（放在它后面）。morph 为真时副本用"平滑"转场进入：元素保留 id，
 * 用户在副本里挪动、缩放、改颜色，放映时就会平滑地变过去（PowerPoint 做平滑切换也是这个流程）。
 */
export function duplicateSlide(id: string, o: { morph?: boolean } = {}): Command {
  let newId: string | null = null;
  return {
    label: o.morph ? '复制页面用于平滑切换' : '复制页面',
    run: (doc) => {
      const i = indexOfSlide(doc, id);
      if (i < 0) return doc;
      const copy = cloneSlide(doc.slides[i]);
      if (o.morph) copy.transition = { preset: MORPH_TRANSITION };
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

/**
 * 换效果：保留同名字段（如标题），图片字段不跨效果保留，其余用新效果默认值。
 * 布局调整和入场动画不保留：不同效果的元素和默认布局完全不同，沿用旧设置只会把元素推到奇怪的位置。
 */
export function changeSlideEffect(id: string, effect: string): Command {
  return {
    label: '更换效果',
    run: (doc) =>
      mapSlide(doc, id, (s) => {
        if (s.effect === effect) return s;
        const meta = EffectCatalog.require(effect);
        const raw: Record<string, unknown> = { ...meta.defaults };
        // 同名、同类的字段沿用（例如标题）；图片、模型不跨效果沿用。
        // 列表只在两边条目有相同字段时沿用（时间线的"时间、事件"不会变成数据组的"数值"），再按新效果规范化
        for (const f of meta.fields) {
          const old = s.props[f.key];
          if (old === undefined || f.kind === 'image' || f.kind === 'model') continue;
          if (f.kind !== 'list') { if (!Array.isArray(old)) raw[f.key] = old; continue; }
          const keys = new Set(f.fields.map((x) => x.key));
          if (Array.isArray(old) && old.some((it) => Object.keys(it).some((k) => keys.has(k)))) raw[f.key] = old;
        }
        const props = normalizeProps(meta, raw);
        const { variant: _variant, ...rest } = s;
        const next = withSlideMap({ ...rest, effect, props, duration: meta.defaultDuration }, 'elements', undefined);
        return withSlideMap(next, 'motions', undefined);
      }),
  };
}

/**
 * 换版式。元素的微调清掉（不同版式里元素的默认位置完全不同，沿用偏移只会把东西推歪），
 * 换过的入场动画保留。
 */
export function setSlideVariant(id: string, variant: string): Command {
  return {
    label: '更换版式',
    run: (doc) =>
      mapSlide(doc, id, (s) => {
        const meta = EffectCatalog.require(s.effect);
        const v = resolveVariant(meta, variant);
        if (v === resolveVariant(meta, s.variant)) return s;
        const { variant: _old, ...rest } = s;
        const next: Slide = v === meta.variants[0].id ? rest : { ...rest, variant: v };
        return withSlideMap(next, 'elements', undefined);
      }),
  };
}

/** 这一页单独用的画面风格；undefined = 跟随整份演示 */
export function setSlideLook(id: string, look: string | undefined): Command {
  return {
    label: '修改本页风格',
    run: (doc) =>
      mapSlide(doc, id, (s) => {
        const next = normalizeLookId(look);
        if (next === s.look) return s;
        const { look: _old, ...rest } = s;
        return next ? { ...rest, look: next } : rest;
      }),
  };
}

/** 改一页的演讲备注。连续打字合并成一步撤销（失焦时 sealHistory） */
export function setSlideNotes(id: string, notes: string): Command {
  return {
    label: '修改备注',
    mergeKey: `notes:${id}`,
    run: (doc) =>
      mapSlide(doc, id, (s) => {
        const next = normalizeNotes(notes);
        if (next === s.notes) return s;
        const { notes: _old, ...rest } = s;
        return next ? { ...rest, notes: next } : rest;
      }),
  };
}
