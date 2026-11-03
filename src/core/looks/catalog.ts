import type { Theme } from '../model/types';
import { findFont } from '../fonts/catalog';

/**
 * 画面风格（纯数据）：背景、装饰、文字颜色、字体、卡片样式、光效和排版。
 * 效果只负责"画什么、怎么动"，颜色和质感全部从这里取，所以同一套效果能画出完全不同的气质。
 * 渲染端的解释在 engine/look.ts；新增风格只需在 LOOKS 里加一项（单元测试会检查数据）。
 */

/** 深色风格用叠加发光，浅色风格用普通混合（白底上叠加发光看不见） */
export type LookTone = 'dark' | 'light';

/** 背景装饰：粒子、光斑、透视网格、细线圆环、点阵、流线、无 */
export type Backdrop = 'particles' | 'bokeh' | 'grid' | 'rings' | 'dots' | 'waves' | 'none';
export const BACKDROPS: readonly Backdrop[] = ['particles', 'bokeh', 'grid', 'rings', 'dots', 'waves', 'none'];

/** 卡片质感：玻璃（半透明）、实色（带投影）、描边 */
export type SurfaceKind = 'glass' | 'solid' | 'outline';

/**
 * 卡片样式。border 为 'accent' 的实色卡片画一条主题色色条（竖卡在顶部、横条在左侧），不画描边。
 * shadow：soft 柔和投影，hard 波普风的实色错位投影。
 */
export interface SurfaceDef {
  kind: SurfaceKind;
  fill: string;
  border: LookColor;
  borderWidth?: number;
  shadow?: 'soft' | 'hard';
}

/** 颜色。'accent' = 主题色 */
export type LookColor = string;

export interface LookDef {
  id: string;
  label: string;
  description: string;
  tone: LookTone;
  /** 背景：上 → 下的渐变；glow 是画面中上方的一团柔光（'accent' 表示用主题色） */
  background: { top: string; bottom: string; glow?: LookColor };
  backdrop: Backdrop;
  /** 文字颜色：标题（上 → 下渐变）、正文、次要文字 */
  text: { heading: [string, string]; body: string; muted: string };
  /** 卡片、头像占位、图片占位的样式 */
  surface: SurfaceDef;
  /** 字体：标题和正文分开选；spacing 是标题字间距（以字号为单位） */
  fonts: { heading: string; body: string; headingWeight: number; bodyWeight: number; spacing: number };
  /** 光晕强度（0 = 没有光晕） */
  glow: number;
  /** 后期辉光强度（浅色风格必须是 0，否则整个白底都会"发光"） */
  bloom: number;
  /** 暗角强度 0～1 */
  vignette: number;
  /** 文字扫光强度倍数（0 = 不扫光） */
  sweep: number;
  /** 标题对齐：居中，或靠左（杂志、商务风） */
  align: 'center' | 'left';
}

const DARK_TEXT = { heading: ['#ffffff', '#c9ccd6'] as [string, string], body: '#d5d8e0', muted: '#a9aebb' };

export const DEFAULT_LOOK = 'classic';
/** 只知道背景深浅时配的风格（导入 PowerPoint 时用）：浅色背景用"纯白棚拍"，深色背景用"黑白高定" */
export const LOOK_FOR_TONE: Readonly<Record<LookTone, string>> = { light: 'studio', dark: 'mono' };

export const LOOKS: readonly LookDef[] = [
  {
    id: 'classic', label: '暗夜辉光', description: '黑场、粒子、发光，经典科技发布会',
    tone: 'dark', background: { top: '#000000', bottom: '#000000' }, backdrop: 'particles',
    text: DARK_TEXT,
    surface: { kind: 'glass', fill: 'rgba(255,255,255,0.05)', border: 'accent' },
    fonts: { heading: 'system', body: 'system', headingWeight: 800, bodyWeight: 400, spacing: 0.05 },
    glow: 1, bloom: 0.55, vignette: 0.45, sweep: 1, align: 'center',
  },
  {
    id: 'studio', label: '纯白棚拍', description: '干净的白底、粗黑体、实色卡片，像苹果官网',
    tone: 'light', background: { top: '#ffffff', bottom: '#eef0f3' }, backdrop: 'none',
    text: { heading: ['#0b0c0f', '#2a2d34'], body: '#33363d', muted: '#7a7f8a' },
    surface: { kind: 'solid', fill: '#ffffff', border: 'rgba(15,20,30,0.08)', borderWidth: 2, shadow: 'soft' },
    fonts: { heading: 'noto-sans', body: 'noto-sans', headingWeight: 900, bodyWeight: 400, spacing: 0.01 },
    glow: 0.35, bloom: 0, vignette: 0.06, sweep: 0, align: 'left',
  },
  {
    id: 'editorial', label: '杂志叙事', description: '米色纸感、宋体标题、细线装饰，像一本杂志',
    tone: 'light', background: { top: '#f6f1e7', bottom: '#ece4d4' }, backdrop: 'rings',
    text: { heading: ['#1d1a16', '#3a332a'], body: '#3b352d', muted: '#8a7f6e' },
    surface: { kind: 'outline', fill: 'rgba(255,255,255,0)', border: '#1d1a16', borderWidth: 2 },
    fonts: { heading: 'noto-serif', body: 'noto-serif', headingWeight: 900, bodyWeight: 400, spacing: 0.02 },
    glow: 0, bloom: 0, vignette: 0.1, sweep: 0, align: 'left',
  },
  {
    id: 'techgrid', label: '未来网格', description: '深蓝夜空下的透视网格、细体大字距，赛博科技感',
    tone: 'dark', background: { top: '#020617', bottom: '#000000', glow: 'accent' }, backdrop: 'grid',
    text: { heading: ['#ffffff', '#9fb4d6'], body: '#c8d4e8', muted: '#7d8ba3' },
    surface: { kind: 'outline', fill: 'rgba(10,30,60,0.35)', border: 'accent' },
    fonts: { heading: 'noto-sans', body: 'noto-sans', headingWeight: 300, bodyWeight: 300, spacing: 0.16 },
    glow: 0.9, bloom: 0.8, vignette: 0.5, sweep: 1.2, align: 'center',
  },
  {
    id: 'aurora', label: '极光霓虹', description: '紫色夜幕、大颗光斑、创意粗体，潮流又梦幻',
    tone: 'dark', background: { top: '#1b0a3d', bottom: '#05020c', glow: 'accent' }, backdrop: 'bokeh',
    text: { heading: ['#ffffff', '#e2c9ff'], body: '#e6dcf5', muted: '#a597c0' },
    surface: { kind: 'glass', fill: 'rgba(255,255,255,0.07)', border: 'accent' },
    fonts: { heading: 'zcool-qingke', body: 'noto-sans', headingWeight: 400, bodyWeight: 400, spacing: 0.06 },
    glow: 1.2, bloom: 0.4, vignette: 0.4, sweep: 1, align: 'center',
  },
  {
    id: 'ink', label: '东方水墨', description: '宣纸底色、毛笔标题、流动的墨线，国潮与新春',
    tone: 'light', background: { top: '#f3ecdf', bottom: '#e5d9c4' }, backdrop: 'waves',
    text: { heading: ['#141210', '#2e2924'], body: '#3a332b', muted: '#857a6a' },
    surface: { kind: 'outline', fill: 'rgba(255,252,245,0.5)', border: 'accent' },
    fonts: { heading: 'mashanzheng', body: 'noto-serif', headingWeight: 400, bodyWeight: 400, spacing: 0.08 },
    glow: 0.25, bloom: 0, vignette: 0.18, sweep: 0, align: 'center',
  },
  {
    id: 'corporate', label: '商务简报', description: '浅蓝灰底、清晰黑体、横条要点，正式又好读',
    tone: 'light', background: { top: '#f7f9fc', bottom: '#e6ecf5' }, backdrop: 'waves',
    text: { heading: ['#0f1b2d', '#1f3150'], body: '#2b3a52', muted: '#6b7a93' },
    surface: { kind: 'solid', fill: '#ffffff', border: 'accent', shadow: 'soft' },
    fonts: { heading: 'noto-sans', body: 'noto-sans', headingWeight: 700, bodyWeight: 400, spacing: 0.02 },
    glow: 0.3, bloom: 0, vignette: 0.05, sweep: 0, align: 'left',
  },
  {
    id: 'gala', label: '金色盛典', description: '酒红暗场、金色宋体、暖色光斑，年会颁奖的仪式感',
    tone: 'dark', background: { top: '#2a0a10', bottom: '#080103', glow: '#ff9b4a' }, backdrop: 'bokeh',
    text: { heading: ['#fff4d6', '#d9a54a'], body: '#f1dfc0', muted: '#b89a74' },
    surface: { kind: 'glass', fill: 'rgba(255,220,160,0.06)', border: '#d9a54a' },
    fonts: { heading: 'noto-serif', body: 'noto-serif', headingWeight: 900, bodyWeight: 400, spacing: 0.08 },
    glow: 1.1, bloom: 0.65, vignette: 0.55, sweep: 1.2, align: 'center',
  },
  {
    id: 'pop', label: '撞色潮玩', description: '明黄底、黑色粗描边、圆润字体和点阵，活泼抢眼',
    tone: 'light', background: { top: '#ffe03a', bottom: '#ffc928' }, backdrop: 'dots',
    text: { heading: ['#111111', '#111111'], body: '#1a1a1a', muted: '#4d4230' },
    surface: { kind: 'solid', fill: '#ffffff', border: '#111111', borderWidth: 7, shadow: 'hard' },
    fonts: { heading: 'zcool-kuaile', body: 'noto-sans', headingWeight: 400, bodyWeight: 500, spacing: 0.04 },
    glow: 0, bloom: 0, vignette: 0, sweep: 0, align: 'center',
  },
  {
    id: 'mono', label: '黑白高定', description: '炭灰底、细线圆环、纤细宋体，克制的高级感',
    tone: 'dark', background: { top: '#151515', bottom: '#0a0a0a' }, backdrop: 'rings',
    text: { heading: ['#f4f4f2', '#cfcfca'], body: '#d6d6d1', muted: '#8d8d88' },
    surface: { kind: 'outline', fill: 'rgba(255,255,255,0.02)', border: 'rgba(255,255,255,0.35)' },
    fonts: { heading: 'noto-serif', body: 'noto-sans', headingWeight: 300, bodyWeight: 300, spacing: 0.18 },
    glow: 0.25, bloom: 0.25, vignette: 0.35, sweep: 0.5, align: 'center',
  },
  {
    id: 'soft', label: '柔光莫兰迪', description: '雾粉灰底、柔和光斑、文艺字体，温柔有温度',
    tone: 'light', background: { top: '#efe8e3', bottom: '#e0d6cf' }, backdrop: 'bokeh',
    text: { heading: ['#3d3330', '#5a4b46'], body: '#4d423e', muted: '#8f817b' },
    surface: { kind: 'solid', fill: 'rgba(255,255,255,0.62)', border: 'rgba(90,70,60,0.12)', borderWidth: 2, shadow: 'soft' },
    fonts: { heading: 'zcool-xiaowei', body: 'noto-sans', headingWeight: 400, bodyWeight: 400, spacing: 0.1 },
    glow: 0.8, bloom: 0, vignette: 0.08, sweep: 0, align: 'center',
  },
];

export const findLook = (id: unknown): LookDef | undefined => LOOKS.find((l) => l.id === id);

/** 一份演示实际使用的风格：主题里选的风格（缺省为经典暗夜），再叠上用户换的标题字体 */
export function resolveLook(theme: Pick<Theme, 'look' | 'font'>): LookDef {
  const base = findLook(theme.look) ?? findLook(DEFAULT_LOOK)!;
  if (!theme.font || !findFont(theme.font) || theme.font === base.fonts.heading) return base;
  return { ...base, fonts: { ...base.fonts, heading: theme.font } };
}

/** 某一页实际使用的风格：页面自己选了风格时用它，否则跟随整份（字体设置照样叠上） */
export function slideTheme<T extends Pick<Theme, 'look' | 'font'>>(theme: T, slide: { look?: string }): T {
  return slide.look ? { ...theme, look: slide.look } : theme;
}

/** 主题里的 look / font 字段：认识的留下，不认识的去掉（显示为默认） */
export function normalizeLookId(raw: unknown): string | undefined {
  return findLook(raw) ? (raw as string) : undefined;
}
export function normalizeFontId(raw: unknown): string | undefined {
  return findFont(raw) ? (raw as string) : undefined;
}

