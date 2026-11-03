import { useSyncExternalStore } from 'react';
import type { ObjectFormat } from '../../core/objects/format';

/**
 * 格式刷的状态：刷下来的格式，等着刷到下一个点到的元素上。界面状态，不进文档。
 * 单击"格式刷"刷一次就收起；双击（sticky）可以连着刷好几个，按 Esc 或再点一下按钮收起——和 PowerPoint 一样。
 */
export interface PainterState {
  format: ObjectFormat;
  sticky: boolean;
}

let state: PainterState | null = null;
/** 复制下来的格式（Ctrl + Shift + C），Ctrl + Shift + V 粘贴到选中的东西上；拿起格式刷时也会记下 */
let copied: ObjectFormat | null = null;
const listeners = new Set<() => void>();

const set = (next: PainterState | null) => {
  if (state === next) return;
  state = next;
  listeners.forEach((l) => l());
};

export const formatPainter = {
  get: () => state,
  pick: (format: ObjectFormat, sticky = false) => { copied = format; set({ format, sticky }); },
  /** 只复制格式，不拿起格式刷 */
  copy: (format: ObjectFormat) => { copied = format; },
  copied: () => copied,
  /** 刷完一次：不是连刷就收起 */
  used: () => { if (state && !state.sticky) set(null); },
  stop: () => set(null),
  subscribe(fn: () => void) {
    listeners.add(fn);
    return () => { listeners.delete(fn); };
  },
};

export function useFormatPainter(): PainterState | null {
  return useSyncExternalStore(formatPainter.subscribe, formatPainter.get);
}
