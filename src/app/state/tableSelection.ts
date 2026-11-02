import { useSyncExternalStore } from 'react';
import type { CellPos } from '../../core/objects';

/**
 * 表格里选中的一块格子（在表格里拖过几格时）。属性面板据此只改这几格的文字和底色，Delete 清空它们。
 * 和 textEditing 一样只是界面状态，不进文档、不进撤销。
 */
export interface TableSelection {
  /** 表格的 id */
  id: string;
  /** 开始拖的那一格、拖到的那一格 */
  anchor: CellPos;
  focus: CellPos;
}

let current: TableSelection | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

const same = (a: TableSelection | null, b: TableSelection | null) =>
  a === b || (!!a && !!b && a.id === b.id && a.anchor.join() === b.anchor.join() && a.focus.join() === b.focus.join());

export const tableSelection = {
  get: () => current,
  set(next: TableSelection | null) {
    if (same(current, next)) return;
    current = next;
    notify();
  },
  clear() {
    tableSelection.set(null);
  },
  subscribe(fn: () => void) {
    listeners.add(fn);
    return () => { listeners.delete(fn); };
  },
};

export function useTableSelection(): TableSelection | null {
  return useSyncExternalStore(tableSelection.subscribe, tableSelection.get);
}
