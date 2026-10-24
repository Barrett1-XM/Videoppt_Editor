import type { ColorValue } from '../model/types';
import type { LookDef } from '../looks/catalog';

/**
 * 自由元素可以用的"风格颜色"：不写死色值，而是跟随当前画面风格（换风格、换主题色时一起变）。
 * 这里只有名字；每个名字在某个风格下是什么颜色，由渲染端的 LookStyle.color() 决定。
 */
export interface ThemeColorInfo {
  id: string;
  label: string;
}

export const THEME_COLORS: readonly ThemeColorInfo[] = [
  { id: 'accent', label: '主题色' },
  { id: 'heading', label: '标题色' },
  { id: 'body', label: '正文色' },
  { id: 'muted', label: '次要文字' },
  { id: 'surface', label: '卡片底色' },
  { id: 'background', label: '背景色' },
];

const HEX = /^#[0-9a-f]{6}$/i;

export const isThemeColor = (v: unknown): v is string => THEME_COLORS.some((c) => c.id === v);
export const isHexColor = (v: unknown): v is string => typeof v === 'string' && HEX.test(v);

/** 合法的颜色：#rrggbb 或风格颜色名 */
export const isColorValue = (v: unknown): v is ColorValue => isHexColor(v) || isThemeColor(v);

/** 规范化颜色：十六进制统一成小写，不合法时返回 undefined */
export function normalizeColor(v: unknown): ColorValue | undefined {
  if (isThemeColor(v)) return v;
  return isHexColor(v) ? v.toLowerCase() : undefined;
}

/** 颜色面板里的常用色（在风格颜色之外） */
export const PRESET_COLORS: readonly string[] = [
  '#ffffff', '#d9dde4', '#8a93a3', '#3a4150', '#11141a', '#000000',
  '#ff4d4f', '#ff8a3d', '#ffc53d', '#52c41a', '#13c2c2', '#1677ff',
  '#2f54eb', '#722ed1', '#eb2f96', '#a0522d', '#c8a96a', '#0f766e',
];

/**
 * 颜色在某个画面风格下的实际值（CSS）。标题色取标题渐变的上端；accent 是主题色。
 * 渲染端（LookStyle.color）和界面（颜色面板、文字编辑框）都用它，保证看到的颜色一致。
 */
export function resolveColor(value: ColorValue, look: LookDef, accent: string): string {
  switch (value) {
    case 'accent': return accent;
    case 'heading': return look.text.heading[0];
    case 'body': return look.text.body;
    case 'muted': return look.text.muted;
    case 'surface': return look.surface.fill;
    case 'background': return look.background.top;
    default: return value;
  }
}
