import { useSyncExternalStore } from 'react';

/**
 * 正在裁剪的图片（画布上的裁剪模式）。界面状态，不进文档；
 * 双击图片、右键菜单、外观面板的"裁剪"按钮都通过它进入，Esc、Enter、点别处退出。
 */
let cropping: string | null = null;
const listeners = new Set<() => void>();

const set = (id: string | null) => {
  if (cropping === id) return;
  cropping = id;
  listeners.forEach((l) => l());
};

export const imageCropping = {
  get: () => cropping,
  start: (id: string) => set(id),
  stop: () => set(null),
  subscribe(fn: () => void) {
    listeners.add(fn);
    return () => { listeners.delete(fn); };
  },
};

export function useImageCropping(): string | null {
  return useSyncExternalStore(imageCropping.subscribe, imageCropping.get);
}
