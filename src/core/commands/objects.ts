import type { Command } from './types';
import type {
  ChartObject, ChartOptions, DiagramObject, IconObject, ImageObject, LineObject, ModelObject, ShapeObject, Slide, SlideObject, TableDesign, TableObject,
  TextObject, TextStyle, VideoObject,
} from '../model/types';
import { createId } from '../model/ids';
import { findSlide } from '../model/queries';
import { mapSlide, withObjects } from './helpers';
import { cloneObjects } from '../objects/factory';
import { MAX_OBJECTS, dissolveLoneGroups, normalizeObject } from '../objects/normalize';
import { SHAPE_TEXT_SIZE } from '../objects/text';
import { TABLE_TEXT_SIZE } from '../objects/table';
import { objectRef } from '../objects/items';
import { applyFormat, type ObjectFormat } from '../objects/format';

/**
 * 自由元素的编辑命令：插入、修改、删除、叠放顺序、组合。
 * 所有结果都经过 normalizeObject，命令之后的文档一定合法；没有实际变化时返回原文档（不进撤销历史）。
 */

/** 所有种类的字段合在一起（kind、id 不能改）；文字样式只需要给出要改的那几项 */
type Fields<T> = Omit<T, 'kind' | 'id' | 'style' | 'textStyle' | 'design' | 'options'>;
type AllFields = Fields<TextObject> & Fields<ShapeObject> & Fields<LineObject> & Fields<ImageObject> & Fields<IconObject> & Fields<TableObject>
  & Fields<ChartObject> & Fields<DiagramObject> & Fields<VideoObject> & Fields<ModelObject>;
/** 文字样式、表格样式、图表选项只需要给出要改的那几项（值为 undefined 的恢复缺省） */
export type ObjectPatch = Partial<AllFields> & {
  style?: Partial<TextStyle>;
  textStyle?: Partial<TextStyle>;
  design?: Partial<TableDesign>;
  options?: Partial<ChartOptions>;
};

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** 把修改应用到一个元素上：不属于这种元素的字段会被规范化丢掉；值为 undefined 的字段恢复缺省 */
export function patchObject(o: SlideObject, patch: ObjectPatch): SlideObject {
  const { style, textStyle, design, options, ...rest } = patch;
  const merged: Record<string, unknown> = { ...o, ...rest };
  if (style && o.kind === 'text') merged.style = { ...o.style, ...style };
  if (textStyle && o.kind === 'shape') merged.textStyle = { size: SHAPE_TEXT_SIZE, ...o.textStyle, ...textStyle };
  if (textStyle && o.kind === 'table') merged.textStyle = { size: TABLE_TEXT_SIZE, ...o.textStyle, ...textStyle };
  if (design && o.kind === 'table') merged.design = { ...o.design, ...design };
  if (options && o.kind === 'chart') merged.options = { ...o.options, ...options };
  const next = normalizeObject(merged);
  return next && !same(next, o) ? next : o;
}

/** 改一页的自由元素列表；fn 返回原数组表示没变化 */
function mapObjects(doc: Parameters<Command['run']>[0], slideId: string, fn: (objects: SlideObject[], s: Slide) => SlideObject[]) {
  return mapSlide(doc, slideId, (s) => withObjects(s, fn(s.objects ?? [], s)));
}

/** 插入元素（放在最上层），插入后选中它们 */
export function insertObjects(slideId: string, objects: SlideObject[], label = '插入元素'): Command {
  const valid = objects.map((o) => normalizeObject(o)).filter((o): o is SlideObject => !!o);
  return {
    label,
    run: (doc) => mapObjects(doc, slideId, (list) => (valid.length && list.length + valid.length <= MAX_OBJECTS ? [...list, ...valid] : list)),
    selectItems: (after) => {
      const slide = findSlide(after, slideId);
      return valid.filter((o) => slide?.objects?.some((x) => x.id === o.id)).map((o) => objectRef(o.id));
    },
  };
}

/**
 * 修改一个或多个元素（patches 的键是元素 id）。拖动、连续输入时会连续发出，
 * 同一个 mergeKey 的修改合并成一步撤销；松手、失焦时 sealHistory 结束合并。
 */
export function updateObjects(slideId: string, patches: Record<string, ObjectPatch>, label = '修改元素', mergeKey?: string): Command {
  return {
    label,
    mergeKey: mergeKey && `objects:${slideId}:${mergeKey}`,
    run: (doc) => mapObjects(doc, slideId, (list) => {
      let changed = false;
      const next = list.map((o) => {
        const p = patches[o.id];
        if (!p) return o;
        const n = patchObject(o, p);
        if (n !== o) changed = true;
        return n;
      });
      return changed ? next : list;
    }),
  };
}

export function updateObject(slideId: string, id: string, patch: ObjectPatch, label?: string, mergeKey?: string): Command {
  return updateObjects(slideId, { [id]: patch }, label, mergeKey);
}

/** 用算好的新元素整体替换（按 id 对应），例如整体缩放一个组合 */
export function replaceObjects(slideId: string, objects: SlideObject[], label = '调整元素', mergeKey?: string): Command {
  const byId = new Map(objects.map((o) => [o.id, normalizeObject(o)]));
  return {
    label,
    mergeKey: mergeKey && `objects:${slideId}:${mergeKey}`,
    run: (doc) => mapObjects(doc, slideId, (list) => {
      let changed = false;
      const next = list.map((o) => {
        const n = byId.get(o.id);
        if (!n || same(n, o)) return o;
        changed = true;
        return n;
      });
      return changed ? next : list;
    }),
  };
}

export function removeObjects(slideId: string, ids: readonly string[]): Command {
  const drop = new Set(ids);
  return {
    label: '删除元素',
    run: (doc) => mapObjects(doc, slideId, (list) => {
      const next = list.filter((o) => !drop.has(o.id));
      return next.length === list.length ? list : dissolveLoneGroups(next);
    }),
    selectItems: () => [],
  };
}

/** 再制：复制选中的元素放在原件上方，稍微错开，并选中副本 */
export function duplicateObjects(slideId: string, ids: readonly string[], offset: [number, number] = [0.25, -0.25]): Command {
  let copies: SlideObject[] = [];
  return {
    label: '再制元素',
    run: (doc) => mapObjects(doc, slideId, (list) => {
      const picked = list.filter((o) => ids.includes(o.id));
      if (!picked.length || list.length + picked.length > MAX_OBJECTS) return list;
      copies = cloneObjects(picked, offset);
      return [...list, ...copies];
    }),
    selectItems: () => copies.map((o) => objectRef(o.id)),
  };
}

export type ReorderOp = 'forward' | 'backward' | 'front' | 'back';

export const REORDER_OPS: readonly { id: ReorderOp; label: string }[] = [
  { id: 'front', label: '置于顶层' },
  { id: 'forward', label: '上移一层' },
  { id: 'backward', label: '下移一层' },
  { id: 'back', label: '置于底层' },
];

/**
 * 调整叠放顺序。多个元素一起移动时保持它们之间的相对顺序；
 * 上移/下移一层是越过相邻的一个未选中元素（和 PowerPoint 一样）。
 */
export function reorderObjects(slideId: string, ids: readonly string[], op: ReorderOp): Command {
  const label = REORDER_OPS.find((o) => o.id === op)!.label;
  return {
    label,
    run: (doc) => mapObjects(doc, slideId, (list) => {
      const picked = new Set(ids);
      if (!list.some((o) => picked.has(o.id))) return list;
      let next: SlideObject[];
      if (op === 'front' || op === 'back') {
        const moving = list.filter((o) => picked.has(o.id));
        const rest = list.filter((o) => !picked.has(o.id));
        next = op === 'front' ? [...rest, ...moving] : [...moving, ...rest];
      } else {
        next = [...list];
        const up = op === 'forward';
        const order = next.map((_, i) => i);
        if (up) order.reverse();
        for (const i of order) {
          const j = up ? i + 1 : i - 1;
          if (!picked.has(next[i].id) || j < 0 || j >= next.length || picked.has(next[j].id)) continue;
          [next[i], next[j]] = [next[j], next[i]];
        }
      }
      return next.every((o, i) => o === list[i]) ? list : next;
    }),
  };
}

/**
 * 组合：至少两个元素。组合的成员在叠放顺序上排到一起，放在最上面那个成员的位置。
 */
export function groupObjects(slideId: string, ids: readonly string[]): Command {
  return {
    label: '组合',
    run: (doc) => mapObjects(doc, slideId, (list) => {
      const picked = new Set(ids);
      const members = list.filter((o) => picked.has(o.id));
      if (members.length < 2) return list;
      const group = createId();
      const top = Math.max(...members.map((m) => list.indexOf(m)));
      const below = list.slice(0, top + 1).filter((o) => !picked.has(o.id));
      const above = list.slice(top + 1);
      return dissolveLoneGroups([...below, ...members.map((m) => ({ ...m, group })), ...above]);
    }),
  };
}

export function ungroupObjects(slideId: string, ids: readonly string[]): Command {
  return {
    label: '取消组合',
    run: (doc) => mapObjects(doc, slideId, (list) => {
      const groups = new Set(list.filter((o) => ids.includes(o.id) && o.group).map((o) => o.group));
      if (!groups.size) return list;
      return list.map((o) => {
        if (!o.group || !groups.has(o.group)) return o;
        const { group: _group, ...rest } = o;
        return rest as SlideObject;
      });
    }),
  };
}

/** 格式刷：把刷下来的格式刷到这些元素上（锁定的不刷），一步撤销 */
export function pasteFormat(slideId: string, ids: readonly string[], format: ObjectFormat): Command {
  const want = new Set(ids);
  return {
    label: '格式刷',
    run: (doc) => mapObjects(doc, slideId, (list) => {
      let changed = false;
      const next = list.map((o) => {
        if (!want.has(o.id) || o.locked) return o;
        const n = normalizeObject(applyFormat(o, format));
        if (!n || same(n, o)) return o;
        changed = true;
        return n;
      });
      return changed ? next : list;
    }),
  };
}
