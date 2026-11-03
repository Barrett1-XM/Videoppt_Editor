import type { ElementDef } from '../effects/types';
import type { Slide, SlideObject } from '../model/types';
import { slideElements } from '../effects/catalog';
import { resolveLayout } from '../layout/layout';
import { findShape } from './shapes';
import { findIcon } from '../icons/catalog';
import { plainText } from '../richtext/rich';
import { chartLabel } from './chart';
import { diagramLabel } from './diagram';

/**
 * "页面里的东西"的统一视图。一页里有两类可以选中、拖动的东西：
 * - 效果元素：效果画出来的标题、卡片……（Slide.elements 里存相对默认位置的偏移）
 * - 自由元素：用户插入的文字、形状……（Slide.objects 里存绝对位置）
 * 画布、属性面板、快捷键、时间轴都通过"引用"（ref）指代它们：效果元素的 ref 就是元素名（title、card1），
 * 自由元素的 ref 是 "obj:" + id。元素名里没有冒号，所以两者不会撞。
 */

export const OBJECT_REF_PREFIX = 'obj:';

export const objectRef = (id: string) => OBJECT_REF_PREFIX + id;
export const isObjectRef = (ref: string) => ref.startsWith(OBJECT_REF_PREFIX);
/** 自由元素的 id；不是自由元素时返回 null */
export const objectIdOf = (ref: string): string | null => (isObjectRef(ref) ? ref.slice(OBJECT_REF_PREFIX.length) : null);

export const findObject = (slide: Slide, id: string | null | undefined): SlideObject | undefined =>
  id ? slide.objects?.find((o) => o.id === id) : undefined;

export const objectOfRef = (slide: Slide, ref: string): SlideObject | undefined => findObject(slide, objectIdOf(ref));

/** 自由元素入场动画缺省的开始时间（秒），晚于页面的淡入 */
export const OBJECT_ENTER_AT = 0.3;

export type SlideItem =
  | { kind: 'element'; ref: string; label: string; enterAt: number; element: ElementDef }
  | { kind: 'object'; ref: string; label: string; enterAt: number; object: SlideObject };

/** 自由元素在列表里显示的名字：用户起的名字，或者按内容起名 */
export function objectLabel(o: SlideObject): string {
  if (o.name) return o.name;
  const clip = (s: string) => {
    const t = s.replace(/\s+/g, ' ').trim();
    return Array.from(t).length > 12 ? Array.from(t).slice(0, 12).join('') + '…' : t;
  };
  switch (o.kind) {
    case 'text': { const t = plainText(o.text); return t.trim() ? clip(t) : '空文本框'; }
    case 'shape': { const t = o.text ? plainText(o.text) : ''; return t.trim() ? clip(t) : findShape(o.shape)?.label ?? '形状'; }
    case 'line': return o.end === 'arrow' || o.start === 'arrow' ? '箭头' : '线条';
    case 'image': return '图片';
    case 'icon': return `图标：${findIcon(o.icon)?.label ?? o.icon}`;
    case 'table': return `表格 ${o.cells.length}×${o.cols.length}`;
    case 'chart': return chartLabel(o);
    case 'diagram': return diagramLabel(o);
    case 'video': return '视频';
    case 'model': return o.src ? '3D 模型' : '3D 模型（示意）';
  }
}

/**
 * 一页里所有可以选中的东西：自由元素在前（上层的排前面，和图层面板一致），效果元素在后。
 */
export function slideItems(slide: Slide): SlideItem[] {
  const objects: SlideItem[] = [...(slide.objects ?? [])].reverse().map((o) => ({
    kind: 'object', ref: objectRef(o.id), label: objectLabel(o), enterAt: OBJECT_ENTER_AT, object: o,
  }));
  const elements: SlideItem[] = slideElements(slide).map((e) => ({ kind: 'element', ref: e.key, label: e.label, enterAt: e.enterAt, element: e }));
  return [...objects, ...elements];
}

/** 这一页里存在这个引用吗（选择、快捷键用来过滤失效的引用） */
export function hasItem(slide: Slide, ref: string): boolean {
  const id = objectIdOf(ref);
  return id ? !!findObject(slide, id) : slideElements(slide).some((e) => e.key === ref);
}

/**
 * 东西的"位置"：自由元素是中心坐标 (x, y)，效果元素是相对默认位置的偏移 (dx, dy)。
 * 两者单位相同（舞台单位），所以拖动、微调、对齐都可以统一成"位置 + 位移"。
 */
export function itemPosition(slide: Slide, ref: string): [number, number] | undefined {
  const id = objectIdOf(ref);
  if (id) {
    const o = findObject(slide, id);
    return o ? [o.x, o.y] : undefined;
  }
  if (!slideElements(slide).some((e) => e.key === ref)) return undefined;
  const l = resolveLayout(slide.elements?.[ref]);
  return [l.dx, l.dy];
}

/** 能不能在画面上拖动：锁定的自由元素不能 */
export function isMovable(slide: Slide, ref: string): boolean {
  const id = objectIdOf(ref);
  return id ? !findObject(slide, id)?.locked : true;
}

/**
 * 把同一组合里的其他成员也加进选择（点中组里任何一个，等于选中整组）。保持原有顺序，去重。
 * open 是进入了的组合，它的成员按单个选中、不展开。
 */
export function expandGroups(slide: Slide, refs: readonly string[], open: string | null = null): string[] {
  const groups = new Set(refs.map((r) => objectOfRef(slide, r)?.group).filter((g): g is string => !!g && g !== open));
  const out = [...refs];
  if (groups.size) for (const o of slide.objects ?? []) if (o.group && groups.has(o.group)) out.push(objectRef(o.id));
  return [...new Set(out)];
}

/** 选择里的自由元素（按叠放顺序，从下到上） */
export function selectedObjects(slide: Slide, refs: readonly string[]): SlideObject[] {
  const ids = new Set(refs.map(objectIdOf).filter((id): id is string => !!id));
  return (slide.objects ?? []).filter((o) => ids.has(o.id));
}
