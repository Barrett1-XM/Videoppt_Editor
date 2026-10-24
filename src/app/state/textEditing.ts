import { useSyncExternalStore } from 'react';

/**
 * 画面上正在直接编辑文字的自由元素（双击文本框或形状、按 Enter、刚插入文本框时）。只是界面状态，不属于文档，
 * 所以不放进 EditorStore；画布、快捷键、属性面板通过它协调（编辑时快捷键让给输入框）。
 */
export interface TextEditingState {
  /** 元素 id（不是引用） */
  id: string;
  /** 开始时全选文字（刚插入的文本框，直接打字就替换掉示例文字） */
  selectAll: boolean;
}

let editing: TextEditingState | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

export const textEditing = {
  get: () => editing,
  start(id: string, selectAll = false) {
    if (editing?.id === id) return;
    editing = { id, selectAll };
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
