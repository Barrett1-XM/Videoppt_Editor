import type { ColorValue, RunFormat, TextStyle } from '../model/types';
import { findFont, nearestWeight, requireFont, type FontDef } from '../fonts/catalog';
import type { LookDef } from '../looks/catalog';
import { normalizeColor } from './colors';

/**
 * 文字样式的规则：缺省值、取值范围、规范化。文本框和形状里的字共用一套样式，只是缺省值不同。
 */

/** 跟随画面风格的字体：标题字体、正文字体 */
export const FONT_ROLES = [
  { id: 'heading', label: '标题字体' },
  { id: 'body', label: '正文字体' },
] as const;

export const TEXT_SIZE_MIN = 0.06;
export const TEXT_SIZE_MAX = 4;
export const LINE_HEIGHT_MIN = 0.8;
export const LINE_HEIGHT_MAX = 3;
export const SPACING_MIN = -0.2;
export const SPACING_MAX = 1;
export const PARA_SPACING_MAX = 3;

export type TextAlign = 'left' | 'center' | 'right';
export type TextVAlign = 'top' | 'middle' | 'bottom';

/** 所有字段都填好的文字样式（weight 没有 = 用字体在画面风格里的默认字重） */
export interface ResolvedTextStyle {
  font: string;
  size: number;
  weight?: number;
  italic: boolean;
  underline: boolean;
  color: ColorValue;
  align: TextAlign;
  valign: TextVAlign;
  lineHeight: number;
  spacing: number;
  paraSpacing: number;
}

/** 文字放在哪：文本框、形状里、表格的单元格里（缺省颜色、对齐不同） */
export type TextContext = 'box' | 'shape' | 'cell';

const DEFAULTS: Record<TextContext, Omit<ResolvedTextStyle, 'size'>> = {
  box: { font: 'body', italic: false, underline: false, color: 'body', align: 'left', valign: 'top', lineHeight: 1.4, spacing: 0, paraSpacing: 0 },
  shape: { font: 'body', italic: false, underline: false, color: '#ffffff', align: 'center', valign: 'middle', lineHeight: 1.3, spacing: 0, paraSpacing: 0 },
  cell: { font: 'body', italic: false, underline: false, color: 'body', align: 'left', valign: 'middle', lineHeight: 1.3, spacing: 0, paraSpacing: 0 },
};

/** 形状里的字缺省多大（和形状的大小无关，用户自己调） */
export const SHAPE_TEXT_SIZE = 0.26;

export const isFontChoice = (v: unknown): v is string => FONT_ROLES.some((r) => r.id === v) || !!findFont(v);

export function resolveTextStyle(s: TextStyle | undefined, context: TextContext): ResolvedTextStyle {
  const d = DEFAULTS[context];
  return {
    font: s?.font ?? d.font,
    size: s?.size ?? SHAPE_TEXT_SIZE,
    weight: s?.weight,
    italic: s?.italic ?? d.italic,
    underline: s?.underline ?? d.underline,
    color: s?.color ?? d.color,
    align: s?.align ?? d.align,
    valign: s?.valign ?? d.valign,
    lineHeight: s?.lineHeight ?? d.lineHeight,
    spacing: s?.spacing ?? d.spacing,
    paraSpacing: s?.paraSpacing ?? d.paraSpacing,
  };
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const round3 = (v: number) => Math.round(v * 1000) / 1000;
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/**
 * 规范化文字样式：非法值丢掉、数值夹紧，等于缺省值的字段不存（size 总是存）。
 * 返回 undefined 表示 raw 不是对象。
 */
export function normalizeTextStyle(raw: unknown, context: TextContext): TextStyle | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const d = DEFAULTS[context];
  const out: TextStyle = { size: finite(r.size) ? round3(clamp(r.size, TEXT_SIZE_MIN, TEXT_SIZE_MAX)) : SHAPE_TEXT_SIZE };
  if (isFontChoice(r.font) && r.font !== d.font) out.font = r.font;
  if (finite(r.weight)) out.weight = Math.round(clamp(r.weight, 100, 900) / 100) * 100;
  if (r.italic === true) out.italic = true;
  if (r.underline === true) out.underline = true;
  const color = normalizeColor(r.color);
  if (color && color !== d.color) out.color = color;
  if (r.align === 'left' || r.align === 'center' || r.align === 'right') { if (r.align !== d.align) out.align = r.align; }
  if (r.valign === 'top' || r.valign === 'middle' || r.valign === 'bottom') { if (r.valign !== d.valign) out.valign = r.valign; }
  if (finite(r.lineHeight)) { const v = round3(clamp(r.lineHeight, LINE_HEIGHT_MIN, LINE_HEIGHT_MAX)); if (v !== d.lineHeight) out.lineHeight = v; }
  if (finite(r.spacing)) { const v = round3(clamp(r.spacing, SPACING_MIN, SPACING_MAX)); if (v !== d.spacing) out.spacing = v; }
  if (finite(r.paraSpacing)) { const v = round3(clamp(r.paraSpacing, 0, PARA_SPACING_MAX)); if (v !== d.paraSpacing) out.paraSpacing = v; }
  return out;
}

/** 实际字重：没有单独设置时，跟随风格的字体用风格给的字重，指定字体用常规字重 */
export function effectiveWeight(s: ResolvedTextStyle, look: LookDef): number {
  if (s.weight !== undefined) return s.weight;
  if (s.font === 'heading') return look.fonts.headingWeight;
  if (s.font === 'body') return look.fonts.bodyWeight;
  return 400;
}

/** 字重 600 及以上算粗体 */
export const BOLD_WEIGHT = 700;
export const REGULAR_WEIGHT = 400;
export const isBoldWeight = (w: number) => w >= 600;

/**
 * 文字实际用的字体和字重：'heading' / 'body' 跟随画面风格（字重也跟随），否则是字体目录里的字体。
 * 字重换成这个字体最接近的可用字重，避免浏览器"假粗体"。
 */
export function resolveFont(s: ResolvedTextStyle, look: LookDef): { def: FontDef; weight: number } {
  const def = requireFont(s.font === 'heading' ? look.fonts.heading : s.font === 'body' ? look.fonts.body : s.font);
  return { def, weight: nearestWeight(def, effectiveWeight(s, look)) };
}

/** 一截文字实际的样式：元素的文字样式，再盖上这一截自己的格式 */
export interface RunStyle {
  font: string;
  size: number;
  weight: number;
  italic: boolean;
  underline: boolean;
  strike: boolean;
  color: ColorValue;
}

/**
 * 一截文字实际的样式。字重：这一截写了加粗 / 不加粗就用粗体 / 常规，否则跟随元素
 * （元素也没写时跟随字体在画面风格里的默认字重）。字体换了时，跟随的字重按新字体算。
 */
export function runStyle(base: ResolvedTextStyle, f: RunFormat, look: LookDef): RunStyle {
  const font = f.font ?? base.font;
  const weight = f.bold === undefined ? effectiveWeight({ ...base, font }, look) : f.bold ? BOLD_WEIGHT : REGULAR_WEIGHT;
  return {
    font, weight,
    size: f.size ?? base.size,
    italic: f.italic ?? base.italic,
    underline: f.underline ?? base.underline,
    strike: f.strike ?? false,
    color: f.color ?? base.color,
  };
}

/** 一截文字是否显示为粗体 */
export const runIsBold = (base: ResolvedTextStyle, f: RunFormat, look: LookDef) => isBoldWeight(runStyle(base, f, look).weight);

/** 一截文字实际用的字体和字重（换成字体最接近的可用字重） */
export function resolveRunFont(s: RunStyle, look: LookDef): { def: FontDef; weight: number } {
  const def = requireFont(s.font === 'heading' ? look.fonts.heading : s.font === 'body' ? look.fonts.body : s.font);
  return { def, weight: nearestWeight(def, s.weight) };
}
