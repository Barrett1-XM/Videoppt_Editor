import { useSyncExternalStore } from 'react';
import { DEFAULT_GRID, GRID_SIZES } from '../../core/layout/guides';

/**
 * 编辑区的查看设置：视图（普通 / 页面浏览）、画布缩放、标尺、网格、参考线。
 * 只是个人习惯，不进文档、不进撤销历史；除了缩放，其余记在本机，下次打开还是这样。
 * 参考线本身在文档里（每份演示自己的），这里只管显示不显示、吸附不吸附。
 */
export interface ViewPrefs {
  /** 普通视图（画布 + 属性面板）还是页面浏览（所有页面排成网格） */
  view: 'normal' | 'sorter';
  /** 画布缩放：1 = 适应窗口 */
  zoom: number;
  rulers: boolean;
  grid: boolean;
  /** 网格间距（像素，1920 宽的成片） */
  gridSize: number;
  /** 拖动时吸附到网格 */
  snapGrid: boolean;
  /** 显示参考线（拖动时吸附到参考线） */
  guides: boolean;
}

export const ZOOM_MIN = 0.5;
export const ZOOM_MAX = 4;
/** 缩放按钮、快捷键一档一档跳的档位 */
export const ZOOM_STEPS = [0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4] as const;

const KEY = 'vppt.view';
const DEFAULTS: ViewPrefs = { view: 'normal', zoom: 1, rulers: false, grid: false, gridSize: DEFAULT_GRID, snapGrid: true, guides: true };
/** 记在本机的字段（缩放和视图每次打开都从默认开始） */
const STORED = ['rulers', 'grid', 'gridSize', 'snapGrid', 'guides'] as const;

function load(): ViewPrefs {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<ViewPrefs>;
    const out = { ...DEFAULTS };
    for (const k of STORED) if (typeof raw[k] === typeof DEFAULTS[k]) (out as Record<string, unknown>)[k] = raw[k];
    if (!(GRID_SIZES as readonly number[]).includes(out.gridSize)) out.gridSize = DEFAULT_GRID;
    return out;
  } catch {
    return { ...DEFAULTS };
  }
}

let prefs = load();
const listeners = new Set<() => void>();

export const clampZoom = (z: number) => Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Math.round(z * 100) / 100));

export const viewPrefs = {
  get: () => prefs,
  set(patch: Partial<ViewPrefs>) {
    const next = { ...prefs, ...patch };
    if (patch.zoom !== undefined) next.zoom = clampZoom(patch.zoom);
    if (STORED.every((k) => next[k] === prefs[k]) && next.zoom === prefs.zoom && next.view === prefs.view) return;
    prefs = next;
    try { localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(STORED.map((k) => [k, prefs[k]])))); } catch { /* 存不了就算了 */ }
    listeners.forEach((l) => l());
  },
  toggle(key: 'rulers' | 'grid' | 'snapGrid' | 'guides') {
    viewPrefs.set({ [key]: !prefs[key] });
  },
  /** 放大或缩小一档（d = 1 放大，-1 缩小） */
  zoomStep(d: 1 | -1) {
    const z = prefs.zoom;
    const next = d > 0 ? ZOOM_STEPS.find((s) => s > z + 1e-6) : [...ZOOM_STEPS].reverse().find((s) => s < z - 1e-6);
    viewPrefs.set({ zoom: next ?? z });
  },
  subscribe(fn: () => void) {
    listeners.add(fn);
    return () => { listeners.delete(fn); };
  },
};

export function useViewPrefs(): ViewPrefs {
  return useSyncExternalStore(viewPrefs.subscribe, viewPrefs.get);
}
