import { useSyncExternalStore } from 'react';
import { isHexColor } from '../../core/objects';

/**
 * 最近用过的自定义颜色（记在本机，跨工程共用）。只是个人习惯，不属于文档。
 */
const KEY = 'vppt.recentColors';
const MAX = 8;
const listeners = new Set<() => void>();

function read(): string[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '[]') as unknown;
    return Array.isArray(raw) ? raw.filter(isHexColor).slice(0, MAX) : [];
  } catch {
    return [];
  }
}

let colors = read();

export const recentColors = {
  get: () => colors,
  add(hex: string) {
    if (!isHexColor(hex)) return;
    const next = [hex.toLowerCase(), ...colors.filter((c) => c !== hex.toLowerCase())].slice(0, MAX);
    if (next.join() === colors.join()) return;
    colors = next;
    try { localStorage.setItem(KEY, JSON.stringify(colors)); } catch { /* 存不了就只在这次打开时记住 */ }
    listeners.forEach((l) => l());
  },
  subscribe(fn: () => void) {
    listeners.add(fn);
    return () => { listeners.delete(fn); };
  },
};

export const useRecentColors = () => useSyncExternalStore(recentColors.subscribe, recentColors.get);
