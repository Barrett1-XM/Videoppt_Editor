import type { LineObject, Presentation, Slide, SlideMaster, SlideObject } from '../model/types';
import { MAX_OBJECTS } from '../objects/normalize';

/**
 * 母版（Presentation.master）：每一页最底层共用的元素和背景。
 *
 * 编辑时把母版当成一张"虚拟页面"（id 为 MASTER_SLIDE_ID 的空白页）：选中它就进入母版视图，
 * 所有改页面、改自由元素的命令照常对它起作用（core/commands 的 mapSlide 会把改动写回母版），
 * 所以插入、对齐、组合、格式刷、撤销这些不用为母版另写一套。
 *
 * 画的时候（core/templates 的 styledSlide）把母版元素垫在页面自己的元素下面：id 加上前缀、锁定、去掉入场动画，
 * 不会和页面上的元素重名，普通视图里也点不到（engine 的点选跳过它们）。
 */

/** 母版这张虚拟页面的 id */
export const MASTER_SLIDE_ID = '__master__';
/** 画到页面上的母版元素的 id 前缀 */
export const MASTER_OBJECT_PREFIX = 'master:';
/** 母版视图里循环播放的时长（秒）：母版元素没有动画，够看清就行 */
const MASTER_DURATION = 4;
/** 母版上最多这么多元素（和一页一样） */
export const MASTER_MAX_OBJECTS = MAX_OBJECTS;

export const isMasterSlideId = (id: string | null | undefined): boolean => id === MASTER_SLIDE_ID;
export const isMasterObjectId = (id: string): boolean => id.startsWith(MASTER_OBJECT_PREFIX);

/** 母版上有没有东西（元素或背景） */
export const hasMaster = (doc: Pick<Presentation, 'master'>): boolean => !!(doc.master?.objects?.length || doc.master?.background);

const EMPTY_MASTER_SLIDE: Slide = { id: MASTER_SLIDE_ID, effect: 'blank', duration: MASTER_DURATION, props: {} };
const virtualSlides = new WeakMap<SlideMaster, Slide>();

/**
 * 母版对应的虚拟页面。同一个母版对象总是返回同一个页面对象（界面订阅它时不会白白重画）。
 */
export function masterSlide(doc: Pick<Presentation, 'master'>): Slide {
  const m = doc.master;
  if (!m) return EMPTY_MASTER_SLIDE;
  let s = virtualSlides.get(m);
  if (!s) {
    s = { ...EMPTY_MASTER_SLIDE };
    if (m.objects?.length) s.objects = m.objects;
    if (m.background) s.background = m.background;
    virtualSlides.set(m, s);
  }
  return s;
}

/** 虚拟页面 → 母版；什么都没有时 undefined */
export function masterFromSlide(s: Slide): SlideMaster | undefined {
  const m: SlideMaster = {};
  if (s.objects?.length) m.objects = s.objects;
  if (s.background) m.background = s.background;
  return m.objects || m.background ? m : undefined;
}

/** 用改虚拟页面的方式改母版；fn 返回原页面表示没变化 */
export function mapMaster(doc: Presentation, fn: (s: Slide) => Slide): Presentation {
  const before = masterSlide(doc);
  const after = fn(before);
  if (after === before) return doc;
  return withMaster(doc, masterFromSlide(after));
}

/** 换掉整个母版（undefined = 不要母版） */
export function withMaster(doc: Presentation, master: SlideMaster | undefined): Presentation {
  if (master === doc.master) return doc;
  const next = { ...doc };
  if (master) next.master = master;
  else delete next.master;
  return next;
}

const prefixed = (id: string) => MASTER_OBJECT_PREFIX + id;

/** 一个母版元素画到页面上时的样子：id、组合、连接线两端加前缀，锁定，没有入场动画 */
function placed(o: SlideObject): SlideObject {
  const { motion: _m, ...rest } = o;
  const out = { ...rest, id: prefixed(o.id), locked: true } as SlideObject;
  if (o.group) out.group = prefixed(o.group);
  if (o.kind === 'line') {
    const line = out as LineObject;
    if (o.from) line.from = { ...o.from, id: prefixed(o.from.id) };
    if (o.to) line.to = { ...o.to, id: prefixed(o.to.id) };
  }
  return out;
}

const placedLists = new WeakMap<SlideMaster, SlideObject[]>();
function placedObjects(m: SlideMaster): SlideObject[] {
  let list = placedLists.get(m);
  if (!list) placedLists.set(m, (list = (m.objects ?? []).map(placed)));
  return list;
}

/**
 * 一页实际画出来的样子：母版元素垫在页面元素下面，页面没有自己的背景时用母版背景。
 * 页面关掉了母版（hideMaster）或者就是母版本身时原样返回。
 */
export function applyMaster(doc: Pick<Presentation, 'master'>, slide: Slide): Slide {
  const m = doc.master;
  if (!m || slide.hideMaster || slide.id === MASTER_SLIDE_ID) return slide;
  const under = placedObjects(m);
  const background = slide.background ?? m.background;
  if (!under.length && background === slide.background) return slide;
  const out: Slide = { ...slide };
  if (under.length) out.objects = [...under, ...(slide.objects ?? [])];
  if (background) out.background = background;
  return out;
}

/** 有多少页在用母版（没有关掉的） */
export const pagesUsingMaster = (doc: Presentation): number => doc.slides.filter((s) => !s.hideMaster).length;

/**
 * 把页面上的元素挪到母版（"放到每一页"）：从页面上拿走，放到母版最上层，id 和组合保持不变；
 * 母版上已经有同 id 的元素时换一个 id。返回挪过去之后的 [页面元素, 母版元素]。
 */
export function moveToMaster(pageObjects: readonly SlideObject[], masterObjects: readonly SlideObject[], ids: ReadonlySet<string>, newId: () => string): [SlideObject[], SlideObject[]] {
  const taken = new Set(masterObjects.map((o) => o.id));
  const rename = new Map<string, string>();
  const moving = pageObjects.filter((o) => ids.has(o.id));
  for (const o of moving) if (taken.has(o.id)) rename.set(o.id, newId());
  const renamed = moving.map((o) => {
    const { motion: _m, ...rest } = o;
    const out = { ...rest, id: rename.get(o.id) ?? o.id } as SlideObject;
    if (out.kind === 'line' && o.kind === 'line') {
      // 接在没一起挪过来的元素上的线头，断开（留在原位）
      if (o.from) { if (ids.has(o.from.id)) out.from = { ...o.from, id: rename.get(o.from.id) ?? o.from.id }; else delete out.from; }
      if (o.to) { if (ids.has(o.to.id)) out.to = { ...o.to, id: rename.get(o.to.id) ?? o.to.id }; else delete out.to; }
    }
    return out;
  });
  return [pageObjects.filter((o) => !ids.has(o.id)), [...masterObjects, ...renamed].slice(0, MASTER_MAX_OBJECTS)];
}
