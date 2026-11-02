import type { EditorStore } from '../../core/store/EditorStore';
import type { ColorValue, Slide, TableDesign, TableObject } from '../../core/model/types';
import { updateObject } from '../../core/commands';
import { findSlide } from '../../core/model/queries';
import {
  cellRange, clampRange, clearCells, distributeColumns, distributeRows, fillCells, insertCols, insertRows, removeCols, removeRows,
  selectedObjects, wholeTable, type CellPos, type CellRange,
} from '../../core/objects';
import { tableSelection } from '../state/tableSelection';
import { textEditing } from '../state/textEditing';

/**
 * 表格的操作：插入、删除行列，平均分布，底色，清空，表格样式。属性面板、右键菜单、快捷键、单元格编辑框共用。
 *
 * "当前的格子"：正在编辑的那一格，或者在表格里选中的那一块；都没有时插入加在最后、底色改整个表格。
 * 行列变了以后，正在编辑的格子、选中的那一块夹回表格里面（删掉最后一行时光标落到新的最后一行）。
 */

export interface TableTarget {
  slide: Slide;
  table: TableObject;
  /** 当前的格子；null = 没有（按整个表格） */
  range: CellRange | null;
}

/** 只选中了一个表格时返回它和当前的格子 */
export function tableTarget(store: EditorStore): TableTarget | null {
  const s = store.getState();
  const slide = findSlide(s.doc, s.selectedId);
  if (!slide) return null;
  const objects = selectedObjects(slide, s.selection);
  const table = objects.length === 1 && s.selection.length === 1 && objects[0].kind === 'table' ? objects[0] : null;
  if (!table) return null;
  return { slide, table, range: activeRange(table) };
}

/** 表格当前的格子：正在编辑的那一格，或者选中的那一块 */
export function activeRange(table: TableObject): CellRange | null {
  const editing = textEditing.get();
  if (editing?.id === table.id && editing.cell) return clampRange(table, cellRange(editing.cell));
  const sel = tableSelection.get();
  if (sel?.id === table.id) return clampRange(table, cellRange(sel.anchor, sel.focus));
  return null;
}

/**
 * 把表格换成 next（只写变了的部分），之后让编辑中的格子、选中的那一块跟着原来的内容走
 * （在上方插入行后往下挪 shift 行），并落在表格里面。
 */
function commit(store: EditorStore, t: TableTarget, next: TableObject, label: string, mergeKey?: string, shift: CellPos = [0, 0]) {
  if (next === t.table) return;
  store.dispatch(updateObject(t.slide.id, t.table.id, { cols: next.cols, rows: next.rows, cells: next.cells }, label, mergeKey));
  keepInside(next, shift);
}

function keepInside(table: TableObject, shift: CellPos) {
  const clampPos = (p: CellPos): CellPos => [
    Math.max(0, Math.min(p[0] + shift[0], table.cells.length - 1)),
    Math.max(0, Math.min(p[1] + shift[1], table.cols.length - 1)),
  ];
  const editing = textEditing.get();
  if (editing?.id === table.id && editing.cell) {
    const cell = clampPos(editing.cell);
    if (cell.join() !== editing.cell.join()) textEditing.start(table.id, { cell });
  }
  const sel = tableSelection.get();
  if (sel?.id === table.id) tableSelection.set({ id: table.id, anchor: clampPos(sel.anchor), focus: clampPos(sel.focus) });
}

export type RowPlace = 'above' | 'below';
export type ColPlace = 'left' | 'right';

/** 在当前格子的上面 / 下面插入行（选了几行就插几行）；没有当前格子时加在最后 */
export function insertTableRows(store: EditorStore, place: RowPlace) {
  const t = tableTarget(store);
  if (!t) return;
  const r = t.range;
  const at = !r ? t.table.cells.length : place === 'above' ? r.r0 : r.r1 + 1;
  const count = r ? r.r1 - r.r0 + 1 : 1;
  commit(store, t, insertRows(t.table, at, count), '插入行', undefined, [place === 'above' && r ? count : 0, 0]);
}

/** 在当前格子的左边 / 右边插入列（选了几列就插几列）；没有当前格子时加在最后 */
export function insertTableCols(store: EditorStore, place: ColPlace) {
  const t = tableTarget(store);
  if (!t) return;
  const r = t.range;
  const at = !r ? t.table.cols.length : place === 'left' ? r.c0 : r.c1 + 1;
  const count = r ? r.c1 - r.c0 + 1 : 1;
  commit(store, t, insertCols(t.table, at, count), '插入列', undefined, [0, place === 'left' && r ? count : 0]);
}

/** 删掉当前格子所在的行（没有当前格子时删最后一行）。只剩一行时不删 */
export function deleteTableRows(store: EditorStore) {
  const t = tableTarget(store);
  if (!t) return;
  const last = t.table.cells.length - 1;
  commit(store, t, removeRows(t.table, t.range?.r0 ?? last, t.range?.r1 ?? last), '删除行');
}

/** 删掉当前格子所在的列（没有当前格子时删最后一列）。只剩一列时不删 */
export function deleteTableCols(store: EditorStore) {
  const t = tableTarget(store);
  if (!t) return;
  const last = t.table.cols.length - 1;
  commit(store, t, removeCols(t.table, t.range?.c0 ?? last, t.range?.c1 ?? last), '删除列');
}

export function distributeTableColumns(store: EditorStore) {
  const t = tableTarget(store);
  if (t) commit(store, t, distributeColumns(t.table), '平均分布各列');
}

export function distributeTableRows(store: EditorStore) {
  const t = tableTarget(store);
  if (t) commit(store, t, distributeRows(t.table), '平均分布各行');
}

/** 当前格子（没有时整个表格）的底色；undefined = 恢复表格样式的底色 */
export function setCellFill(store: EditorStore, fill: ColorValue | undefined, mergeKey?: string) {
  const t = tableTarget(store);
  if (t) commit(store, t, fillCells(t.table, t.range ?? wholeTable(t.table), fill), '单元格底色', mergeKey);
}

/** 清空选中的那几格的文字（Delete） */
export function clearSelectedCells(store: EditorStore) {
  const t = tableTarget(store);
  if (t?.range) commit(store, t, clearCells(t.table, t.range), '清空单元格');
}

/** 改表格样式（色带、简洁……，表头、隔行……）；值为 undefined 的恢复缺省 */
export function setTableDesign(store: EditorStore, patch: Partial<TableDesign>, label = '表格样式', mergeKey?: string) {
  const t = tableTarget(store);
  if (t) store.dispatch(updateObject(t.slide.id, t.table.id, { design: patch }, label, mergeKey));
}

/** 开始编辑表格的一格（缺省：选中的那一块的第一格，或者左上角） */
export function editTableCell(table: TableObject, cell?: CellPos, caret?: [number, number]) {
  const range = activeRange(table);
  tableSelection.clear();
  textEditing.start(table.id, { cell: cell ?? (range ? [range.r0, range.c0] : [0, 0]), caret });
}

/** 选中了表格里的一块格子（不是在打字）：Delete 清空它们、Esc 先取消它们 */
export function hasCellSelection(store: EditorStore): boolean {
  const t = tableTarget(store);
  return !!t && tableSelection.get()?.id === t.table.id && !textEditing.get();
}
