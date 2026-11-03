import type { Guide } from '../model/types';
import { createId } from '../model/ids';
import type { SnapTargets } from './snap';

/**
 * 参考线和网格：编辑时帮着对齐的辅助线，放映、导出时都不画。
 *
 * 参考线存在文档里（每页共用，像 PowerPoint 一样），位置用舞台坐标（原点在画面中心，x 向右、y 向上）；
 * 网格只是个人的查看设置（不进文档），间距按界面上的像素（1920 宽的成片）给出。
 * 吸附在画面坐标（0～1，y 向下）里算，这里负责两种坐标之间的换算。
 */

/** 一份演示最多这么多条参考线 */
export const MAX_GUIDES = 40;

/** 规范化：去掉坏数据、重复的 id，位置夹在画面范围附近 */
export function normalizeGuides(raw: unknown): Guide[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const ids = new Set<string>();
  const out: Guide[] = [];
  for (const g of raw as Partial<Guide>[]) {
    if (!g || (g.axis !== 'x' && g.axis !== 'y') || !Number.isFinite(g.at)) continue;
    let id = typeof g.id === 'string' && g.id ? g.id : createId();
    if (ids.has(id)) id = createId();
    ids.add(id);
    out.push({ id, axis: g.axis, at: Math.max(-50, Math.min(50, g.at!)) });
    if (out.length >= MAX_GUIDES) break;
  }
  return out.length ? out : undefined;
}

/** 画面大小（舞台单位），见 core/layout/aspect 的 stageFrame */
export interface FrameSize {
  w: number;
  h: number;
}

/** 参考线在画面坐标里的位置（0～1；竖线是 x，横线是 y，y 向下） */
export const guideToScreen = (g: Pick<Guide, 'axis' | 'at'>, f: FrameSize) => (g.axis === 'x' ? 0.5 + g.at / f.w : 0.5 - g.at / f.h);

/** 画面坐标 → 参考线位置（舞台单位），保留三位小数 */
export const screenToGuide = (axis: Guide['axis'], v: number, f: FrameSize) =>
  Math.round((axis === 'x' ? (v - 0.5) * f.w : (0.5 - v) * f.h) * 1000) / 1000;

/** 所有参考线作为吸附目标（画面坐标） */
export function guideTargets(guides: readonly Guide[] | undefined, f: FrameSize): SnapTargets {
  const list = guides ?? [];
  return {
    x: list.filter((g) => g.axis === 'x').map((g) => guideToScreen(g, f)),
    y: list.filter((g) => g.axis === 'y').map((g) => guideToScreen(g, f)),
  };
}

/** 网格间距可选的档位（像素，1920 宽的成片） */
export const GRID_SIZES = [20, 40, 60, 80, 120] as const;
export const DEFAULT_GRID = 60;

/**
 * 网格线（画面坐标）：从画面中心往两边按间距排开，所以中线一定在网格上。
 * framePx 是整个画面的像素大小（见 framePixels）。
 */
export function gridLines(sizePx: number, framePx: { width: number; height: number }): SnapTargets {
  const axis = (total: number) => {
    const step = sizePx / total;
    const out: number[] = [];
    if (!(step > 0)) return out;
    for (let v = 0.5 - Math.floor(0.5 / step) * step; v <= 1 + 1e-9; v += step) out.push(Math.round(v * 1e6) / 1e6);
    return out;
  };
  return { x: axis(framePx.width), y: axis(framePx.height) };
}

/** 把几组吸附目标合在一起 */
export const mergeTargets = (...list: SnapTargets[]): SnapTargets => ({ x: list.flatMap((t) => t.x), y: list.flatMap((t) => t.y) });
