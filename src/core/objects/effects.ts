import type { GlowStyle, GradientFill, InnerShadowStyle, MetalTone, TextEffect, TextEffectKind } from '../model/types';
import { normalizeColor } from './colors';

/**
 * 视觉效果（v1.16）：文字特效、形状的渐变填充 / 玻璃 / 发光边 / 内阴影的数据规则和画法用到的纯计算。
 * 怎么画在 engine/objects（画布 2D），导出 PowerPoint 时的对应在 services/export/pptx。
 */

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const round3 = (v: number) => Math.round(v * 1000) / 1000;
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const num = (v: unknown, lo: number, hi: number, fallback: number) => (finite(v) ? round3(clamp(v, lo, hi)) : fallback);
/** 角度规范到 [0, 360)，取整 */
export const normalizeAngle = (deg: number) => ((Math.round(deg) % 360) + 360) % 360;

// ---------- 文字特效 ----------

export interface TextEffectKindInfo {
  id: TextEffectKind;
  label: string;
}

export const TEXT_EFFECT_KINDS: readonly TextEffectKindInfo[] = [
  { id: 'gradient', label: '渐变' },
  { id: 'metal', label: '金属' },
  { id: 'glow', label: '发光' },
  { id: 'outline', label: '镂空' },
  { id: 'extrude', label: '立体' },
];

export interface MetalToneInfo {
  id: MetalTone;
  label: string;
  /** 从上到下的渐变色标：亮面 → 反光带 → 暗面 → 底部回光 */
  stops: readonly (readonly [number, string])[];
  /** 细描边（让字的边缘利落） */
  edge: string;
}

export const METAL_TONES: readonly MetalToneInfo[] = [
  {
    id: 'silver', label: '银',
    stops: [[0, '#ffffff'], [0.38, '#e3e7ee'], [0.5, '#8d96a6'], [0.56, '#c9ced8'], [0.8, '#f4f6fa'], [1, '#9aa2b1']],
    edge: '#6b7280',
  },
  {
    id: 'gold', label: '金',
    stops: [[0, '#fff6d5'], [0.38, '#f3d27a'], [0.5, '#a8741a'], [0.56, '#e2b453'], [0.8, '#fff0b8'], [1, '#b8862b']],
    edge: '#7a5512',
  },
  {
    id: 'rose', label: '玫瑰金',
    stops: [[0, '#fff1ec'], [0.38, '#f2c2b0'], [0.5, '#a8665a'], [0.56, '#dfa092'], [0.8, '#ffe1d6'], [1, '#b47a6c']],
    edge: '#7c4a40',
  },
  {
    id: 'titanium', label: '钛灰',
    stops: [[0, '#e9ecf1'], [0.38, '#a9b0bc'], [0.5, '#4b525e'], [0.56, '#7f8794'], [0.8, '#c3c9d3'], [1, '#5d6470']],
    edge: '#2f343c',
  },
];

export const findMetalTone = (id: unknown) => METAL_TONES.find((t) => t.id === id);

/** 各种特效的范围（以字号为单位） */
export const GLOW_SIZE_MAX = 1;
export const OUTLINE_WIDTH_MIN = 0.01;
export const OUTLINE_WIDTH_MAX = 0.15;
export const EXTRUDE_DEPTH_MAX = 0.4;

/** 选了一种特效时的默认设置（color 用风格颜色，换风格时跟着变） */
export function defaultTextEffect(kind: TextEffectKind): TextEffect {
  switch (kind) {
    case 'gradient': return { kind, from: 'accent', to: '#ffffff', angle: 0 };
    case 'metal': return { kind, tone: 'silver' };
    case 'glow': return { kind, color: 'accent', size: 0.35 };
    case 'outline': return { kind, width: 0.04 };
    case 'extrude': return { kind, depth: 0.12, angle: 45 };
  }
}

/** 特效画廊：一组现成的搭配，点一下就用 */
export interface TextEffectPreset {
  id: string;
  label: string;
  effect: TextEffect;
}

export const TEXT_EFFECT_PRESETS: readonly TextEffectPreset[] = [
  { id: 'gradient-accent', label: '主题渐变', effect: { kind: 'gradient', from: 'accent', to: '#ffffff', angle: 0 } },
  { id: 'gradient-aurora', label: '极光', effect: { kind: 'gradient', from: '#36d1dc', to: '#a855f7', angle: 0 } },
  { id: 'gradient-sunset', label: '日落', effect: { kind: 'gradient', from: '#ffb347', to: '#ff4d6d', angle: 90 } },
  { id: 'metal-silver', label: '银色金属', effect: { kind: 'metal', tone: 'silver' } },
  { id: 'metal-gold', label: '金色金属', effect: { kind: 'metal', tone: 'gold' } },
  { id: 'metal-rose', label: '玫瑰金', effect: { kind: 'metal', tone: 'rose' } },
  { id: 'glow-accent', label: '霓虹发光', effect: { kind: 'glow', color: 'accent', size: 0.35 } },
  { id: 'glow-soft', label: '柔光', effect: { kind: 'glow', color: 'accent', size: 0.8 } },
  { id: 'outline', label: '镂空', effect: { kind: 'outline', width: 0.04 } },
  { id: 'extrude', label: '立体', effect: { kind: 'extrude', depth: 0.12, angle: 45 } },
];

/** 现成搭配里和这个特效一模一样的那个（画廊里高亮） */
export const matchTextEffectPreset = (e: TextEffect | undefined) =>
  e ? TEXT_EFFECT_PRESETS.find((p) => JSON.stringify(p.effect) === JSON.stringify(e)) : undefined;

/** 规范化文字特效；种类不认识、缺必需的颜色时返回 undefined */
export function normalizeTextEffect(raw: unknown): TextEffect | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  switch (r.kind) {
    case 'gradient': {
      const from = normalizeColor(r.from), to = normalizeColor(r.to);
      if (!from || !to) return undefined;
      return { kind: 'gradient', from, to, angle: finite(r.angle) ? normalizeAngle(r.angle) : 0 };
    }
    case 'metal':
      return { kind: 'metal', tone: findMetalTone(r.tone)?.id ?? 'silver' };
    case 'glow': {
      const color = normalizeColor(r.color);
      if (!color) return undefined;
      return { kind: 'glow', color, size: num(r.size, 0.05, GLOW_SIZE_MAX, 0.35) };
    }
    case 'outline': {
      const out: TextEffect = { kind: 'outline', width: num(r.width, OUTLINE_WIDTH_MIN, OUTLINE_WIDTH_MAX, 0.04) };
      const color = normalizeColor(r.color);
      if (color) out.color = color;
      return out;
    }
    case 'extrude': {
      const out: TextEffect = { kind: 'extrude', depth: num(r.depth, 0.02, EXTRUDE_DEPTH_MAX, 0.12), angle: finite(r.angle) ? normalizeAngle(r.angle) : 45 };
      const color = normalizeColor(r.color);
      if (color) out.color = color;
      return out;
    }
    default:
      return undefined;
  }
}

/**
 * 特效画出字框以外多远（以字号为单位）：发光的光晕、立体字挤出的侧面、描边的一半。
 * 每行文字的贴图按它留出余量，免得效果被切掉。
 */
export function textEffectBleed(e: TextEffect | undefined): { x: number; y: number } {
  if (!e) return { x: 0, y: 0 };
  switch (e.kind) {
    case 'glow': return { x: e.size * 1.2, y: e.size * 1.2 };
    case 'outline': return { x: e.width, y: e.width };
    case 'extrude': {
      const a = (e.angle * Math.PI) / 180;
      return { x: Math.abs(Math.cos(a)) * e.depth + 0.02, y: Math.abs(Math.sin(a)) * e.depth + 0.02 };
    }
    case 'metal': return { x: 0.03, y: 0.03 };
    default: return { x: 0, y: 0 };
  }
}

/** 立体字往外挤的单位方向（画布坐标，y 向下） */
export function extrudeDirection(angle: number): { dx: number; dy: number } {
  const a = (angle * Math.PI) / 180;
  return { dx: Math.cos(a), dy: Math.sin(a) };
}

/**
 * 线性渐变在 w × h 的框里的起点和终点（左上角为原点，y 向下）。和 CSS 的 linear-gradient 一样：
 * 渐变线穿过框的中心，长度刚好让两个角落落在 0 和 1 上，所以任何角度都铺满整个框。
 * angle：0 = 从左到右，90 = 从上到下。
 */
export function gradientLine(angle: number, w: number, h: number): { x0: number; y0: number; x1: number; y1: number } {
  const a = (angle * Math.PI) / 180;
  const dx = Math.cos(a), dy = Math.sin(a);
  const half = (Math.abs(w * dx) + Math.abs(h * dy)) / 2;
  const cx = w / 2, cy = h / 2;
  return { x0: cx - dx * half, y0: cy - dy * half, x1: cx + dx * half, y1: cy + dy * half };
}

// ---------- 形状效果 ----------

export const GLOW_MAX = 1.2;
export const INNER_SHADOW_MAX = 1;

export function normalizeGradientFill(raw: unknown): GradientFill | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const to = normalizeColor(r.to);
  return to ? { to, angle: finite(r.angle) ? normalizeAngle(r.angle) : 90 } : undefined;
}

export function normalizeGlow(raw: unknown): GlowStyle | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const color = normalizeColor(r.color);
  if (!color) return undefined;
  const strength = num(r.strength, 0, 1, 0.8);
  if (strength === 0) return undefined;
  return { color, size: num(r.size, 0.02, GLOW_MAX, 0.25), strength };
}

export function normalizeInnerShadow(raw: unknown): InnerShadowStyle | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const color = normalizeColor(r.color);
  if (!color) return undefined;
  const opacity = num(r.opacity, 0, 1, 0.5);
  if (opacity === 0) return undefined;
  return { color, opacity, blur: num(r.blur, 0.02, INNER_SHADOW_MAX, 0.2) };
}

/** 玻璃的通透程度 0～1；不是数或者是 0 时返回 undefined（不用玻璃） */
export function normalizeGlass(raw: unknown): number | undefined {
  if (!finite(raw) || raw <= 0) return undefined;
  return Math.round(clamp(raw, 0.05, 1) * 100) / 100;
}

export const DEFAULT_GLOW: GlowStyle = { color: 'accent', size: 0.25, strength: 0.8 };
export const DEFAULT_INNER_SHADOW: InnerShadowStyle = { color: '#000000', opacity: 0.5, blur: 0.2 };
export const DEFAULT_GLASS = 0.6;

/** 发光边需要的留白（舞台单位） */
export const glowPadding = (g: GlowStyle | undefined) => (g ? g.size * 2 : 0);
