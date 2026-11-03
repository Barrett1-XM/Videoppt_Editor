import { child, num, type XNode } from './xml';
import type { PptxPackage } from './package';

/**
 * DrawingML 的颜色：sRGB、主题色（schemeClr）、系统色、预设色，以及亮度、色调、透明度这些修饰。
 * 解析成 #rrggbb 和透明度（0～1）。
 */

export interface Rgba {
  hex: string;
  alpha: number;
}

/** 主题配色：dk1、lt1、accent1… → #rrggbb；加上母版的颜色映射（tx1 → dk1 这种） */
export class ThemeColors {
  constructor(private readonly table: Readonly<Record<string, string>>, private readonly map: Readonly<Record<string, string>>) {}

  static read(pkg: PptxPackage, themePath: string | undefined, master: XNode | undefined): ThemeColors {
    const table: Record<string, string> = {};
    const scheme = themePath ? findScheme(pkg.xml(themePath)) : undefined;
    for (const c of scheme?.children ?? []) {
      const v = child(c, 'a:srgbClr')?.attrs.val ?? child(c, 'a:sysClr')?.attrs.lastClr;
      if (v && /^[0-9a-fA-F]{6}$/.test(v)) table[c.name.replace(/^a:/, '')] = `#${v.toLowerCase()}`;
    }
    return new ThemeColors(table, { ...(child(master, 'p:clrMap')?.attrs ?? {}) });
  }

  /** 主题色名（含 tx1、bg1 这种映射名）→ #rrggbb */
  get(name: string): string | undefined {
    const mapped = this.map[name] ?? DEFAULT_MAP[name] ?? name;
    return this.table[mapped];
  }

  get accent(): string | undefined {
    return this.get('accent1');
  }
}

const DEFAULT_MAP: Record<string, string> = { tx1: 'dk1', tx2: 'dk2', bg1: 'lt1', bg2: 'lt2' };

function findScheme(n: XNode | undefined): XNode | undefined {
  if (!n) return undefined;
  for (const c of n.children) {
    if (c.name === 'a:clrScheme') return c;
    const hit = findScheme(c);
    if (hit) return hit;
  }
  return undefined;
}

/** 常用的预设颜色名（其余当黑色） */
const PRESET: Record<string, string> = {
  black: '#000000', white: '#ffffff', red: '#ff0000', green: '#008000', blue: '#0000ff', yellow: '#ffff00',
  gray: '#808080', grey: '#808080', orange: '#ffa500', purple: '#800080', darkGray: '#a9a9a9', lightGray: '#d3d3d3',
};

const COLOR_TAGS = ['a:srgbClr', 'a:schemeClr', 'a:sysClr', 'a:prstClr', 'a:scrgbClr', 'a:hslClr'];

/** 节点下面的颜色元素（solidFill 里面那个） */
export const colorNode = (n: XNode | undefined) => n?.children.find((c) => COLOR_TAGS.includes(c.name));

/**
 * 解析一个颜色元素。phClr（占位色）由 placeholder 提供，主题样式里的颜色用它。
 */
export function readColor(n: XNode | undefined, theme: ThemeColors, placeholder?: Rgba): Rgba | undefined {
  if (!n) return undefined;
  let base: string | undefined;
  let alpha = 1;
  switch (n.name) {
    case 'a:srgbClr': base = /^[0-9a-fA-F]{6}$/.test(n.attrs.val ?? '') ? `#${n.attrs.val.toLowerCase()}` : undefined; break;
    case 'a:schemeClr':
      if (n.attrs.val === 'phClr') { base = placeholder?.hex; alpha = placeholder?.alpha ?? 1; }
      else base = theme.get(n.attrs.val);
      break;
    case 'a:sysClr': base = n.attrs.lastClr ? `#${n.attrs.lastClr.toLowerCase()}` : n.attrs.val === 'window' ? '#ffffff' : '#000000'; break;
    case 'a:prstClr': base = PRESET[n.attrs.val] ?? '#000000'; break;
    case 'a:scrgbClr': {
      const c = (k: string) => Math.round(Math.max(0, Math.min(1, (num(n, k, 0)! / 100000))) * 255);
      base = toHex([c('r'), c('g'), c('b')]);
      break;
    }
    case 'a:hslClr': base = toHex(hslToRgb(num(n, 'hue', 0)! / 21600000, num(n, 'sat', 0)! / 100000, num(n, 'lum', 0)! / 100000)); break;
  }
  if (!base) return undefined;
  let [r, g, b] = fromHex(base);
  for (const m of n.children) {
    const v = num(m, 'val', 0)! / 100000;
    switch (m.name) {
      case 'a:alpha': alpha *= v; break;
      case 'a:lumMod': case 'a:lumOff': {
        const [h, s, l] = rgbToHsl(r, g, b);
        [r, g, b] = hslToRgb(h, s, m.name === 'a:lumMod' ? l * v : l + v);
        break;
      }
      // 色调：向白色靠（tint）、向黑色靠（shade）
      case 'a:tint': [r, g, b] = [r, g, b].map((c) => c + (255 - c) * (1 - v)) as [number, number, number]; break;
      case 'a:shade': [r, g, b] = [r, g, b].map((c) => c * v) as [number, number, number]; break;
    }
  }
  return { hex: toHex([r, g, b]), alpha: Math.max(0, Math.min(1, alpha)) };
}

/** solidFill（或 gradFill 的第一个色标、pattFill 的前景色）的颜色 */
export function fillColor(fill: XNode | undefined, theme: ThemeColors, placeholder?: Rgba): Rgba | undefined {
  if (!fill) return undefined;
  if (fill.name === 'a:solidFill') return readColor(colorNode(fill), theme, placeholder);
  if (fill.name === 'a:gradFill') {
    const stops = child(fill, 'a:gsLst')?.children ?? [];
    return readColor(colorNode(stops[0]), theme, placeholder);
  }
  if (fill.name === 'a:pattFill') return readColor(colorNode(child(fill, 'a:fgClr')), theme, placeholder);
  return undefined;
}

export function fromHex(hex: string): [number, number, number] {
  const v = parseInt(hex.slice(1), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}

export function toHex(c: readonly number[]): string {
  return '#' + c.slice(0, 3).map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
}

/** 相对亮度（0 黑 ～ 1 白），判断深色浅色用 */
export function luminance(hex: string): number {
  const [r, g, b] = fromHex(hex).map((c) => c / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h / 6, s, l];
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  l = Math.max(0, Math.min(1, l));
  if (s === 0) return [l * 255, l * 255, l * 255];
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const f = (t: number) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  return [f(h + 1 / 3) * 255, f(h) * 255, f(h - 1 / 3) * 255];
}
