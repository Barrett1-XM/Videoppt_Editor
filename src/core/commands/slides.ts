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
import { mapSlide, mapSlides, withSlideMap } from './helpers';
import { normalizeSections, reconcileSections, withSections } from '../sections/sections';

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
  return removeSlides([id]);
}

/**
 * 删除若干页（至少保留一页：全选删除时留下第一页）。被删的页是某一节的第一页时，这一节从它的下一页开始。
 * 删完选中原来位置上的那一页。
 */
export function removeSlides(ids: readonly string[]): Command {
  const gone = new Set(ids);
  return {
    label: ids.length > 1 ? `删除 ${ids.length} 页` : '删除页面',
    run: (doc) => {
      let slides = doc.slides.filter((s) => !gone.has(s.id));
      if (slides.length === doc.slides.length) return doc;
      if (!slides.length) {
        if (doc.slides.length === 1) return doc;
        slides = [doc.slides[0]];
      }
      return withSections(doc, slides, reconcileSections(doc, slides));
    },
    select: (after, before) => {
      const i = before.slides.findIndex((s) => gone.has(s.id));
      return after.slides[Math.min(Math.max(0, i), after.slides.length - 1)]?.id ?? null;
    },
  };
}

/** 复制若干页：每页的副本紧跟在它后面，选中第一份副本 */
export function duplicateSlides(ids: readonly string[]): Command {
  const want = new Set(ids);
  let first: string | null = null;
  return {
    label: ids.length > 1 ? `复制 ${ids.length} 页` : '复制页面',
    run: (doc) => {
      first = null;
      const slides = doc.slides.flatMap((s) => {
        if (!want.has(s.id)) return [s];
        const copy = cloneSlide(s);
        first ??= copy.id;
        return [s, copy];
      });
      return slides.length === doc.slides.length ? doc : { ...doc, slides };
    },
    select: () => first,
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
      return withSections(doc, slides, reconcileSections(doc, slides, new Set([id])));
    },
    select: () => id,
  };
}

/**
 * 把若干页（保持它们原来的先后）挪到 before 这一页前面（null = 最后面），拖动排序用。
 * before 也在被挪的页里时，放到它后面第一页不被挪的页前面。挪过去的页归到落点前面那一页所在的节；
 * 给了 section 时归到这一节（拖到某一节第一页的前面：放进这一节的开头，而不是上一节的末尾）。
 */
export function moveSlides(ids: readonly string[], before: string | null, o: { section?: string } = {}): Command {
  const moving = new Set(ids);
  return {
    label: ids.length > 1 ? `移动 ${ids.length} 页` : '移动页面',
    run: (doc) => {
      const picked = doc.slides.filter((s) => moving.has(s.id));
      if (!picked.length) return doc;
      const rest = doc.slides.filter((s) => !moving.has(s.id));
      let anchor = before;
      if (anchor && moving.has(anchor)) {
        const i = indexOfSlide(doc, anchor);
        anchor = doc.slides.slice(i).find((s) => !moving.has(s.id))?.id ?? null;
      }
      const at = anchor ? rest.findIndex((s) => s.id === anchor) : rest.length;
      const slides = [...rest.slice(0, at < 0 ? rest.length : at), ...picked, ...rest.slice(at < 0 ? rest.length : at)];
      let sections = reconcileSections(doc, slides, moving);
      // 落点正好是指定的那一节的开头：挪过来的页成为这一节的开头
      if (o.section && anchor && sections?.some((x) => x.id === o.section && x.start === anchor)) {
        sections = normalizeSections(sections.map((x) => (x.id === o.section ? { ...x, start: picked[0].id } : x)), slides);
      }
      if (slides.every((s, i) => s === doc.slides[i]) && JSON.stringify(sections) === JSON.stringify(doc.sections)) return doc;
      return withSections(doc, slides, sections);
    },
  };
}

/** 隐藏或取消隐藏若干页（放映、导出视频时跳过隐藏的页） */
export function setSlidesHidden(ids: readonly string[], hidden: boolean): Command {
  return {
    label: hidden ? '隐藏页面' : '取消隐藏页面',
    run: (doc) => mapSlides(doc, ids, (s) => {
      if (!!s.hidden === hidden) return s;
      if (hidden) return { ...s, hidden: true };
      const { hidden: _old, ...rest } = s;
      return rest;
    }),
  };
}

/** 一次改若干页的时长 */
export function setSlidesDuration(ids: readonly string[], duration: number): Command {
  return {
    label: '修改时长',
    run: (doc) => mapSlides(doc, ids, (s) => (s.duration === duration ? s : { ...s, duration })),
  };
}

/** 一次改若干页的画面风格；undefined = 跟随整份演示 */
export function setSlidesLook(ids: readonly string[], look: string | undefined): Command {
  const next = normalizeLookId(look);
  return {
    label: '修改页面风格',
    run: (doc) => mapSlides(doc, ids, (s) => {
      if (next === s.look) return s;
      const { look: _old, ...rest } = s;
      return next ? { ...rest, look: next } : rest;
    }),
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
