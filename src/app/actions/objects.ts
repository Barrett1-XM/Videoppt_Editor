import type { EditorStore } from '../../core/store/EditorStore';
import type { Slide, SlideObject } from '../../core/model/types';
import {
  duplicateObjects, groupObjects, insertObjects, removeObjects, reorderObjects, setElementHidden, setItemPositions,
  ungroupObjects, updateObjects, type ObjectPatch, type ReorderOp,
} from '../../core/commands';
import { findSlide } from '../../core/model/queries';
import {
  alignRects, canConnect, createImage, createLine, distributeRects, isMovable, isObjectRef, itemPosition, objectIdOf, objectRef, selectedObjects, slideItems,
  type AlignMode, type DistributeAxis,
} from '../../core/objects';
import { readImageFile } from '../../services/platform/readImageFile';
import { stageStatus } from '../state/stageStatus';
import { clipboard } from '../state/clipboard';

/**
 * 页面里东西的操作：插入、删除、复制粘贴、对齐、组合……功能区、右键菜单、快捷键、属性面板共用，
 * 规则只写在这一处。需要量画面位置的操作（对齐、插入到画面中心）通过 stageStatus 问画布。
 */

const current = (store: EditorStore) => {
  const s = store.getState();
  const slide = findSlide(s.doc, s.selectedId) ?? s.doc.slides[0];
  return { slide, selection: s.selection };
};

/** 选中的自由元素的 id（按叠放顺序） */
export const selectedObjectIds = (slide: Slide, selection: readonly string[]) => selectedObjects(slide, selection).map((o) => o.id);

/**
 * 插入元素：整体平移到画面中心（镜头不在标准机位时也是看到的中心），插入后选中。
 * at 给出时放在那个画面点上（拖放图片）。
 */
export function insertAtCenter(store: EditorStore, objects: SlideObject[], label?: string, at: [number, number] = [0.5, 0.5]) {
  if (!objects.length) return;
  const api = stageStatus.api();
  api?.freeze();
  const target = api?.stagePoint(at) ?? [0, 0];
  const cx = objects.reduce((n, o) => n + o.x, 0) / objects.length, cy = objects.reduce((n, o) => n + o.y, 0) / objects.length;
  const moved = objects.map((o) => ({ ...o, x: o.x - cx + target[0], y: o.y - cy + target[1] }));
  store.dispatch(insertObjects(current(store).slide.id, moved, label));
}

/** 插入一张图片（按原图比例） */
export async function insertImageFile(store: EditorStore, file: File, at?: [number, number]) {
  const src = await readImageFile(file);
  const size = await new Promise<[number, number]>((resolve) => {
    const img = new Image();
    img.onload = () => resolve([img.naturalWidth, img.naturalHeight]);
    img.onerror = () => resolve([16, 9]);
    img.src = src;
  });
  insertAtCenter(store, [createImage(src, size[0], size[1])], '插入图片', at);
}

/** 删除选中的东西：自由元素删掉，效果元素隐藏（效果元素是页面类型的一部分，删不掉） */
export function deleteSelection(store: EditorStore) {
  const { slide, selection } = current(store);
  const ids = selectedObjectIds(slide, selection);
  const elements = selection.filter((r) => !isObjectRef(r));
  if (ids.length) store.dispatch(removeObjects(slide.id, ids));
  for (const key of elements) store.dispatch(setElementHidden(slide.id, key, true));
  store.setSelection([]);
}

export function duplicateSelection(store: EditorStore): boolean {
  const { slide, selection } = current(store);
  const ids = selectedObjectIds(slide, selection);
  if (!ids.length) return false;
  store.dispatch(duplicateObjects(slide.id, ids));
  return true;
}

/** 复制选中的自由元素，返回复制了的元素（没有选中自由元素时为空） */
export function copySelection(store: EditorStore): SlideObject[] {
  const { slide, selection } = current(store);
  const objects = selectedObjects(slide, selection);
  if (objects.length) clipboard.set(objects, slide.id);
  return objects;
}

export function cutSelection(store: EditorStore): SlideObject[] {
  const objects = copySelection(store);
  if (objects.length) store.dispatch({ ...removeObjects(current(store).slide.id, objects.map((o) => o.id)), label: '剪切' });
  return objects;
}

/** 粘贴：给了元素就粘贴它们（来自系统剪贴板），否则粘贴最近复制的 */
export function pasteObjects(store: EditorStore, objects?: SlideObject[]) {
  const { slide } = current(store);
  const list = objects ?? clipboard.take(slide.id);
  if (list.length) store.dispatch(insertObjects(slide.id, list, '粘贴'));
}

/** 方向键微调：选中的东西一起挪（锁定的不动），连按合并成一步撤销 */
export function nudgeSelection(store: EditorStore, dx: number, dy: number) {
  const { slide, selection } = current(store);
  const positions: Record<string, [number, number]> = {};
  for (const ref of selection) {
    const p = itemPosition(slide, ref);
    if (p && isMovable(slide, ref)) positions[ref] = [p[0] + dx, p[1] + dy];
  }
  if (Object.keys(positions).length) store.dispatch(setItemPositions(slide.id, positions, '移动', 'nudge'));
}

/** 按画面上的位移移动一组东西（对齐、分布的结果），一步撤销 */
function moveByScreen(store: EditorStore, refs: string[], deltas: [number, number][], label: string) {
  const api = stageStatus.api();
  const { slide } = current(store);
  if (!api) return;
  const positions: Record<string, [number, number]> = {};
  refs.forEach((ref, i) => {
    const r = api.itemRect(ref), p = itemPosition(slide, ref);
    if (!r || !p || (!deltas[i][0] && !deltas[i][1])) return;
    const c: [number, number] = [r.x + r.w / 2, r.y + r.h / 2];
    const [wx, wy] = api.itemDragDelta(ref, c, [c[0] + deltas[i][0], c[1] + deltas[i][1]]);
    positions[ref] = [p[0] + wx, p[1] + wy];
  });
  if (Object.keys(positions).length) store.dispatch(setItemPositions(slide.id, positions, label));
}

/** 能参与对齐的东西：选中的、没锁定的、画面上看得见的 */
function measurable(store: EditorStore) {
  const api = stageStatus.api();
  api?.freeze();
  const { slide, selection } = current(store);
  const refs = selection.filter((r) => isMovable(slide, r) && api?.itemRect(r));
  return { refs, rects: refs.map((r) => api!.itemRect(r)!) };
}

export function alignSelection(store: EditorStore, mode: AlignMode) {
  const { refs, rects } = measurable(store);
  if (refs.length) moveByScreen(store, refs, alignRects(rects, mode), '对齐');
}

export function distributeSelection(store: EditorStore, axis: DistributeAxis) {
  const { refs, rects } = measurable(store);
  if (refs.length >= 3) moveByScreen(store, refs, distributeRects(rects, axis), '分布');
}

export function groupSelection(store: EditorStore) {
  const { slide, selection } = current(store);
  store.dispatch(groupObjects(slide.id, selectedObjectIds(slide, selection)));
}

export function ungroupSelection(store: EditorStore) {
  const { slide, selection } = current(store);
  store.dispatch(ungroupObjects(slide.id, selectedObjectIds(slide, selection)));
}

export function reorderSelection(store: EditorStore, op: ReorderOp) {
  const { slide, selection } = current(store);
  store.dispatch(reorderObjects(slide.id, selectedObjectIds(slide, selection), op));
}

/**
 * 给选中的自由元素改属性（格式面板用）。patch 可以按元素算（例如每个元素保持自己的左上角）；
 * 拖滑块、取色这类连续修改传 mergeKey，合并成一步撤销。
 */
export function patchSelection(store: EditorStore, patch: ObjectPatch | ((o: SlideObject) => ObjectPatch | undefined), label: string, mergeKey?: string) {
  const { slide, selection } = current(store);
  const patches: Record<string, ObjectPatch> = {};
  for (const o of selectedObjects(slide, selection)) {
    const p = typeof patch === 'function' ? patch(o) : patch;
    if (p) patches[o.id] = p;
  }
  if (Object.keys(patches).length) store.dispatch(updateObjects(slide.id, patches, label, mergeKey && `format:${mergeKey}`));
}

/** 锁定 / 解锁：有任何一个没锁就全部锁上，否则全部解锁 */
export function toggleLockSelection(store: EditorStore) {
  const { slide, selection } = current(store);
  const objects = selectedObjects(slide, selection);
  if (!objects.length) return;
  const locked = !objects.every((o) => o.locked);
  store.dispatch(updateObjects(slide.id, Object.fromEntries(objects.map((o) => [o.id, { locked }])), locked ? '锁定' : '解锁'));
}

/** 选中这一页里所有看得见的东西 */
export function selectAll(store: EditorStore) {
  const { slide } = current(store);
  store.setSelection(slideItems(slide).filter((i) => (i.kind === 'object' ? !i.object.hidden : !slide.elements?.[i.ref]?.hidden)).map((i) => i.ref));
}

/** 选择的概况：界面据此决定显示哪些操作 */
export function selectionInfo(slide: Slide, selection: readonly string[]) {
  const objects = selectedObjects(slide, selection);
  const groups = new Set(objects.map((o) => o.group).filter(Boolean));
  return {
    /** 正好选中两个能接连接线的元素 */
    canConnect: objects.length === 2 && selection.length === 2 && objects.every(canConnect),
    count: selection.length,
    objects,
    hasElements: selection.some((r) => !isObjectRef(r)),
    canGroup: objects.length >= 2 && !(groups.size === 1 && objects.every((o) => o.group)),
    canUngroup: groups.size > 0,
    allLocked: objects.length > 0 && objects.every((o) => o.locked),
  };
}

export { objectIdOf, objectRef };

/**
 * 用箭头把选中的两个元素连起来（先选的指向后选的）：箭头两端接在元素上，元素移动时跟着走。
 * 插入后选中这条箭头。
 */
export function connectSelection(store: EditorStore) {
  const { slide, selection } = current(store);
  const [a, b] = selection.map((r) => objectIdOf(r));
  if (!a || !b || !selectionInfo(slide, selection).canConnect) return;
  const line: SlideObject = { ...createLine('arrow'), from: { id: a, side: 'auto' }, to: { id: b, side: 'auto' } };
  store.dispatch(insertObjects(slide.id, [line], '用箭头连接'));
}
