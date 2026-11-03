import type { Build } from '../model/types';
import { normalizeBezier } from '../motion/motion';
import { isEasing } from '../motion/catalog';
import { createId } from '../model/ids';
import { findBuildKind, findBuildPreset, isBuildStart } from './catalog';

/** 点击动画的取值范围。规则和入场动画一致：非法的丢掉，范围夹紧 */
export const BUILD_DELAY_MAX = 30;
export const BUILD_DURATION_MIN = 0.1;
export const BUILD_DURATION_MAX = 5;
/** 一页最多这么多项（够用，也防止坏文件拖垮放映） */
export const BUILDS_MAX = 200;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const round2 = (v: number) => Math.round(v * 100) / 100;
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** 规范化一项；种类、预设或开始方式不认识时整项无效 */
export function normalizeBuild(raw: unknown): Build | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const kind = findBuildKind(r.kind)?.id;
  if (!kind || typeof r.ref !== 'string' || !r.ref) return undefined;
  if (typeof r.preset !== 'string' || !findBuildPreset(kind, r.preset)) return undefined;
  if (!isBuildStart(r.start)) return undefined;
  const out: Build = { id: typeof r.id === 'string' && r.id ? r.id : createId(), ref: r.ref, kind, preset: r.preset, start: r.start };
  if (isEasing(r.easing)) out.easing = r.easing;
  else {
    const curve = normalizeBezier(r.easing);
    if (curve) out.easing = curve;
  }
  if (finite(r.delay) && r.delay > 0) out.delay = round2(clamp(r.delay, 0, BUILD_DELAY_MAX));
  if (finite(r.duration)) out.duration = round2(clamp(r.duration, BUILD_DURATION_MIN, BUILD_DURATION_MAX));
  return out;
}

/**
 * 规范化整页的点击动画：去掉无效项、指向不存在的东西的项、重复的 id。
 * refs 是这一页可能有的东西（效果的所有元素名 + 自由元素的引用）。一项都不剩时返回 undefined。
 */
export function normalizeBuilds(raw: unknown, refs: ReadonlySet<string>): Build[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out: Build[] = [];
  const ids = new Set<string>();
  for (const item of raw.slice(0, BUILDS_MAX)) {
    const b = normalizeBuild(item);
    if (!b || !refs.has(b.ref)) continue;
    if (ids.has(b.id)) b.id = createId();
    ids.add(b.id);
    out.push(b);
  }
  return out.length ? out : undefined;
}
