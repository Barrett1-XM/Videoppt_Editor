import type { ElementLayout } from '../model/types';

/**
 * 元素布局的纯函数：解析、规范化、修改。界面、命令、引擎、文件校验都用这里的同一套规则，
 * 保证"什么样的布局数据是合法的"只在一个地方定义。
 */

export const SCALE_MIN = 0.2;
export const SCALE_MAX = 5;
/** 偏移量上限（舞台单位）。画面宽约 11.2，超过这个范围元素早已出画 */
export const OFFSET_LIMIT = 20;

/** 所有字段都填好的布局，引擎直接拿来用 */
export interface ResolvedLayout {
  dx: number;
  dy: number;
  scale: number;
  hidden: boolean;
}

export const DEFAULT_LAYOUT: Readonly<ResolvedLayout> = Object.freeze({ dx: 0, dy: 0, scale: 1, hidden: false });

export type ElementLayouts = Record<string, ElementLayout>;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
/** 保留 3 位小数：拖动产生的浮点噪声不进文件，精度对画面也足够 */
const round3 = (v: number) => Math.round(v * 1000) / 1000;
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

export function resolveLayout(l: ElementLayout | undefined): ResolvedLayout {
  return {
    dx: l?.dx ?? DEFAULT_LAYOUT.dx,
    dy: l?.dy ?? DEFAULT_LAYOUT.dy,
    scale: l?.scale ?? DEFAULT_LAYOUT.scale,
    hidden: l?.hidden ?? DEFAULT_LAYOUT.hidden,
  };
}

/**
 * 规范化一条布局：丢掉非法值、夹紧范围、去掉等于默认值的字段。
 * 什么都没调整时返回 undefined，这样文档里只留下真正改过的元素。
 */
export function normalizeLayout(raw: unknown): ElementLayout | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const out: ElementLayout = {};
  if (finite(r.dx)) { const v = round3(clamp(r.dx, -OFFSET_LIMIT, OFFSET_LIMIT)); if (v !== 0) out.dx = v; }
  if (finite(r.dy)) { const v = round3(clamp(r.dy, -OFFSET_LIMIT, OFFSET_LIMIT)); if (v !== 0) out.dy = v; }
  if (finite(r.scale)) { const v = round3(clamp(r.scale, SCALE_MIN, SCALE_MAX)); if (v !== 1) out.scale = v; }
  if (r.hidden === true) out.hidden = true;
  return Object.keys(out).length ? out : undefined;
}

/** 在已有布局上改几个字段，结果同样经过规范化 */
export function patchLayout(base: ElementLayout | undefined, patch: ElementLayout): ElementLayout | undefined {
  return normalizeLayout({ ...base, ...patch });
}

/**
 * 规范化整页的布局表：只保留 allowedKeys 里的元素（效果没声明的元素没有意义），
 * 去掉没调整的元素；一个都不剩时返回 undefined。
 */
export function normalizeLayouts(raw: unknown, allowedKeys: readonly string[]): ElementLayouts | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const out: ElementLayouts = {};
  for (const key of allowedKeys) {
    const l = normalizeLayout((raw as Record<string, unknown>)[key]);
    if (l) out[key] = l;
  }
  return Object.keys(out).length ? out : undefined;
}

/** 替换布局表里的一个元素（layout 为 undefined 表示恢复默认），返回新表 */
export function setLayoutIn(layouts: ElementLayouts | undefined, key: string, layout: ElementLayout | undefined): ElementLayouts | undefined {
  const next: ElementLayouts = { ...layouts };
  if (layout) next[key] = layout;
  else delete next[key];
  return Object.keys(next).length ? next : undefined;
}

/** 两条布局是否等价（规范化后比较） */
export function sameLayout(a: ElementLayout | undefined, b: ElementLayout | undefined): boolean {
  const x = resolveLayout(normalizeLayout(a));
  const y = resolveLayout(normalizeLayout(b));
  return x.dx === y.dx && x.dy === y.dy && x.scale === y.scale && x.hidden === y.hidden;
}
