import { useSyncExternalStore } from 'react';
import type { CellPos } from '../../core/objects';

/**
 * 画面上正在直接编辑文字的自由元素（双击文本框、形状或表格的一格，按 Enter，刚插入文本框时）。
 * 只是界面状态，不属于文档，所以不放进 EditorStore；画布、快捷键、属性面板通过它协调（编辑时快捷键让给输入框）。
 */
export interface TextEditingState {
  /** 元素 id（不是引用） */
  id: string;
  /** 开始时全选文字（刚插入的文本框，直接打字就替换掉示例文字） */
  selectAll: boolean;
  /** 表格：正在编辑哪一格 */
  cell?: CellPos;
  /** 开始时把光标放在画面上的这一点（鼠标点的位置，浏览器窗口坐标）；没有 = 放在最后 */
  caret?: [number, number];
}

export interface StartOptions {
  selectAll?: boolean;
  cell?: CellPos;
  caret?: [number, number];
}

let editing: TextEditingState | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

export const textEditing = {
  get: () => editing,
  start(id: string, options: StartOptions = {}) {
    if (editing?.id === id && editing.cell?.join() === options.cell?.join()) return;
    editing = { id, selectAll: !!options.selectAll, cell: options.cell, caret: options.caret };
    notify();
  },
  stop() {
    if (!editing) return;
    editing = null;
    notify();
  },
  subscribe(fn: () => void) {
    listeners.add(fn);
    return () => { listeners.delete(fn); };
  },
};

export function useTextEditing(): TextEditingState | null {
  return useSyncExternalStore(textEditing.subscribe, textEditing.get);
}
