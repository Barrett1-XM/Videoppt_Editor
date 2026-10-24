import type { Command } from './types';
import type { PropItem, Slide } from '../model/types';
import { EffectCatalog } from '../effects/catalog';
import { isListField, listItems, type EffectMeta, type ListFieldDef } from '../effects/types';
import { blankItem } from '../effects/props';
import { mapSlide } from './helpers';

/**
 * 列表内容（要点、成员、时间节点……）的编辑命令。
 * 列表的每一条对应一个元素（card1、card2……），所以增删、移动条目时，
 * 用户对这些元素做的微调和换的入场动画要跟着条目一起走。
 */

function listField(meta: EffectMeta, key: string): ListFieldDef | undefined {
  const f = meta.fields.find((x) => x.key === key);
  return f && isListField(f) ? f : undefined;
}

/** 这个列表对应的元素名前缀（card、member……） */
const elementPrefixes = (meta: EffectMeta, key: string) => meta.elements.filter((e) => e.list?.field === key).map((e) => e.key);

/**
 * 按条目的新顺序重排元素的微调和入场动画。order[i] = 新的第 i 条原来是第几条（-1 = 新加的）。
 */
function remapElements(s: Slide, meta: EffectMeta, key: string, order: number[], oldCount: number): Slide {
  const prefixes = elementPrefixes(meta, key);
  if (!prefixes.length) return s;
  const remap = <T>(map: Record<string, T> | undefined) => {
    if (!map) return undefined;
    const out: Record<string, T> = {};
    for (const [k, v] of Object.entries(map)) {
      const p = prefixes.find((x) => k.startsWith(x) && /^\d+$/.test(k.slice(x.length)));
      if (!p) out[k] = v; // 不是这个列表的元素，原样保留
      else if (Number(k.slice(p.length)) > oldCount) out[k] = v; // 已删掉的条目留下的微调，保留以便再加回来时还在
    }
    order.forEach((from, to) => {
      if (from < 0) return;
      for (const p of prefixes) if (map[`${p}${from + 1}`] !== undefined) out[`${p}${to + 1}`] = map[`${p}${from + 1}`];
    });
    return Object.keys(out).length ? out : undefined;
  };
  const next: Slide = { ...s };
  const elements = remap(s.elements), motions = remap(s.motions);
  if (elements) next.elements = elements; else delete next.elements;
  if (motions) next.motions = motions; else delete next.motions;
  return next;
}

function editList(id: string, key: string, label: string, edit: (items: PropItem[], f: ListFieldDef) => { items: PropItem[]; order: number[] } | null): Command {
  return {
    label,
    run: (doc) =>
      mapSlide(doc, id, (s) => {
        const meta = EffectCatalog.require(s.effect);
        const f = listField(meta, key);
        if (!f) return s;
        const before = listItems(s.props, key);
        const r = edit(before, f);
        if (!r) return s;
        const next = { ...s, props: { ...s.props, [key]: r.items } };
        return remapElements(next, meta, key, r.order, before.length);
      }),
  };
}

const identity = (n: number) => Array.from({ length: n }, (_, i) => i);

/** 在第 index 条后面加一条（index 缺省 = 加在最后）。新条目复制上一条的结构，内容为空 */
export function addListItem(id: string, key: string, index?: number): Command {
  return editList(id, key, '添加一条', (items, f) => {
    if (items.length >= f.max) return null;
    const at = index === undefined ? items.length : Math.max(0, Math.min(items.length, index + 1));
    const order = identity(items.length);
    order.splice(at, 0, -1);
    return { items: [...items.slice(0, at), blankItem(f), ...items.slice(at)], order };
  });
}

export function removeListItem(id: string, key: string, index: number): Command {
  return editList(id, key, '删除一条', (items, f) => {
    if (items.length <= f.min || index < 0 || index >= items.length) return null;
    const order = identity(items.length).filter((i) => i !== index);
    return { items: items.filter((_, i) => i !== index), order };
  });
}

/** 把第 from 条移到第 to 条的位置 */
export function moveListItem(id: string, key: string, from: number, to: number): Command {
  return editList(id, key, '调整顺序', (items) => {
    const t = Math.max(0, Math.min(items.length - 1, to));
    if (from < 0 || from >= items.length || from === t) return null;
    const order = identity(items.length);
    const [m] = order.splice(from, 1);
    order.splice(t, 0, m);
    return { items: order.map((i) => items[i]), order };
  });
}

/** 改列表里一条的一个字段。连续输入合并成一步撤销 */
export function setListItemProp(id: string, key: string, index: number, sub: string, value: string | number): Command {
  return {
    label: '修改内容',
    mergeKey: `prop:${id}:${key}:${index}:${sub}`,
    run: (doc) =>
      mapSlide(doc, id, (s) => {
        const items = listItems(s.props, key);
        if (!items[index] || items[index][sub] === value) return s;
        const next = items.map((it, i) => (i === index ? { ...it, [sub]: value } : it));
        return { ...s, props: { ...s.props, [key]: next } };
      }),
  };
}
