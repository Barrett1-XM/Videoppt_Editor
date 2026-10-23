import type { BezierCurve, EnterMotion } from '../model/types';
import { findEnterPreset, isEasing } from './catalog';

/** 入场动画数据的纯函数：解析默认值、规范化。规则和 core/layout 一致：非法的丢掉，范围夹紧。 */

export const DEFAULT_ENTER_DURATION = 0.8;
export const ENTER_DELAY_MAX = 30;
export const ENTER_DURATION_MIN = 0.1;
export const ENTER_DURATION_MAX = 5;

export const PACE_MIN = 0.6;
export const PACE_MAX = 1.6;

export type EnterMotions = Record<string, EnterMotion>;

/** 所有字段都填好的入场动画，引擎直接用 */
export interface ResolvedMotion {
  preset: string;
  easing: string | BezierCurve;
  delay: number;
  duration: number;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const round2 = (v: number) => Math.round(v * 100) / 100;
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/**
 * 补齐默认值。enterAt 是效果自带动画里这个元素开始入场的时间（见 ElementDef.enterAt），
 * 用作默认延迟，这样换了动画节奏也不会乱。
 */
export function resolveMotion(m: EnterMotion, enterAt = 0): ResolvedMotion {
  const preset = findEnterPreset(m.preset);
  return {
    preset: m.preset,
    easing: m.easing ?? preset?.easing ?? 'soft',
    delay: m.delay ?? enterAt,
    duration: m.duration ?? DEFAULT_ENTER_DURATION,
  };
}

/** 规范化一条入场动画；预设不认识时整条无效（返回 undefined = 用效果自带动画） */
export function normalizeMotion(raw: unknown): EnterMotion | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  if (typeof r.preset !== 'string' || !findEnterPreset(r.preset)) return undefined;
  const out: EnterMotion = { preset: r.preset };
  if (isEasing(r.easing)) out.easing = r.easing;
  else {
    const curve = normalizeBezier(r.easing);
    if (curve) out.easing = curve;
  }
  if (finite(r.delay)) out.delay = round2(clamp(r.delay, 0, ENTER_DELAY_MAX));
  if (finite(r.duration)) out.duration = round2(clamp(r.duration, ENTER_DURATION_MIN, ENTER_DURATION_MAX));
  return out;
}

/**
 * 规范化自定义贝塞尔曲线：4 个数，x 必须在 0～1（保证时间单调），y 允许略超出 0～1（回弹效果）。
 */
export function normalizeBezier(raw: unknown): BezierCurve | undefined {
  if (!Array.isArray(raw) || raw.length !== 4 || !raw.every(finite)) return undefined;
  const r3 = (v: number) => Math.round(v * 1000) / 1000;
  const [x1, y1, x2, y2] = raw as number[];
  return [r3(clamp(x1, 0, 1)), r3(clamp(y1, -1, 2)), r3(clamp(x2, 0, 1)), r3(clamp(y2, -1, 2))];
}

/** 规范化整页的入场动画表：只保留 allowedKeys 里的元素；一个都不剩时返回 undefined */
export function normalizeMotions(raw: unknown, allowedKeys: readonly string[]): EnterMotions | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const out: EnterMotions = {};
  for (const key of allowedKeys) {
    const m = normalizeMotion((raw as Record<string, unknown>)[key]);
    if (m) out[key] = m;
  }
  return Object.keys(out).length ? out : undefined;
}

/** 规范化整体节奏；1（原速）返回 undefined，文档里不留默认值 */
export function normalizePace(raw: unknown): number | undefined {
  if (!finite(raw)) return undefined;
  const v = round2(clamp(raw, PACE_MIN, PACE_MAX));
  return v === 1 ? undefined : v;
}

export const resolvePace = (pace: number | undefined) => pace ?? 1;
