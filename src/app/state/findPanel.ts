import { useSyncExternalStore } from 'react';

/**
 * 查找和替换面板开没开、是不是替换模式。面板浮在画布右上角，不挡住编辑；界面状态，不进文档。
 * 快捷键 Ctrl + F / Ctrl + H 和功能区的按钮都通过它打开。
 */
export interface FindPanelState {
  replace: boolean;
  /** 每次打开 +1：已经开着时再按 Ctrl + F，把光标放回查找框 */
  focus: number;
}

let state: FindPanelState | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export const findPanel = {
  get: () => state,
  open(replace: boolean) {
    state = { replace: replace || (state?.replace ?? false), focus: (state?.focus ?? 0) + 1 };
    emit();
  },
  setReplace(replace: boolean) {
    if (!state || state.replace === replace) return;
    state = { ...state, replace };
    emit();
  },
  close() {
    if (!state) return;
    state = null;
    emit();
  },
  subscribe(fn: () => void) {
    listeners.add(fn);
    return () => { listeners.delete(fn); };
  },
};

export function useFindPanel(): FindPanelState | null {
  return useSyncExternalStore(findPanel.subscribe, findPanel.get);
}
