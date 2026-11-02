import { useSyncExternalStore } from 'react';

/**
 * 正在编辑数据的图表（打开了"编辑数据"表格的那个）。界面状态，不进文档；
 * 双击图表、右键菜单、图表面板的按钮都通过它打开同一个对话框。
 */
let editing: string | null = null;
const listeners = new Set<() => void>();

export const chartEditing = {
  get: () => editing,
  open(id: string) {
    if (editing === id) return;
    editing = id;
    listeners.forEach((l) => l());
  },
  close() {
    if (editing === null) return;
    editing = null;
    listeners.forEach((l) => l());
  },
  subscribe(fn: () => void) {
    listeners.add(fn);
    return () => { listeners.delete(fn); };
  },
};

export function useChartEditing(): string | null {
  return useSyncExternalStore(chartEditing.subscribe, chartEditing.get);
}
