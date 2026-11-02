import type { TransitionSpec } from '../model/types';

/**
 * 转场目录（纯数据）。实现在 engine/transitions，两边用 id 对应（有单元测试保证）。
 * "黑场"是默认转场：上一页淡出到黑、这一页再淡入，两页不重叠；其他转场在这一页开头和上一页交叠。
 */
export interface TransitionInfo {
  id: string;
  label: string;
  /** 默认时长（秒） */
  duration: number;
}

export const BLACK_TRANSITION = 'black';

export const TRANSITIONS: readonly TransitionInfo[] = [
  { id: BLACK_TRANSITION, label: '黑场', duration: 0.5 },
  { id: 'crossfade', label: '叠化', duration: 0.8 },
  { id: 'zoom', label: '穿越缩放', duration: 0.7 },
  { id: 'whip', label: '甩镜', duration: 0.5 },
  { id: 'leak', label: '漏光', duration: 1.0 },
  { id: 'blur', label: '模糊推移', duration: 0.8 },
  // 平滑：两页里同一个元素平滑地移过去（规则见 core/morph）
  { id: 'morph', label: '平滑', duration: 1.0 },
  // 一镜到底：两页像摆在同一个空间里，镜头拉远、横移过去、再推近
  { id: 'pan', label: '一镜到底', duration: 1.4 },
];

export const TRANSITION_MIN = 0.2;
export const TRANSITION_MAX = 2.5;

export const findTransition = (id: unknown) => TRANSITIONS.find((t) => t.id === id);

/** 补全默认值（没有 = 黑场） */
export function resolveTransition(t: TransitionSpec | undefined): { preset: string; duration: number } {
  const info = findTransition(t?.preset) ?? findTransition(BLACK_TRANSITION)!;
  return { preset: info.id, duration: t?.duration ?? info.duration };
}

export function normalizeTransition(raw: unknown): TransitionSpec | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  if (!findTransition(r.preset)) return undefined;
  const out: TransitionSpec = { preset: r.preset as string };
  if (typeof r.duration === 'number' && Number.isFinite(r.duration)) {
    out.duration = Math.round(Math.min(TRANSITION_MAX, Math.max(TRANSITION_MIN, r.duration)) * 100) / 100;
  }
  return out;
}
