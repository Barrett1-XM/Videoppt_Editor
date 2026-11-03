import type { ImageFilter } from '../model/types';

/**
 * 图片调色（v1.16）：亮度、对比度、饱和度、色温、褪色，以及由它们组成的滤镜预设。
 * applyImageFilter 直接改像素，不依赖浏览器的 canvas filter（Safari 不支持），所以各浏览器和导出结果一致。
 */

export const FILTER_KEYS = ['brightness', 'contrast', 'saturation', 'warmth', 'fade'] as const;
export type FilterKey = (typeof FILTER_KEYS)[number];

export interface FilterKeyInfo {
  key: FilterKey;
  label: string;
  min: number;
  max: number;
}

export const FILTER_CONTROLS: readonly FilterKeyInfo[] = [
  { key: 'brightness', label: '亮度', min: -1, max: 1 },
  { key: 'contrast', label: '对比度', min: -1, max: 1 },
  { key: 'saturation', label: '饱和度', min: -1, max: 1 },
  { key: 'warmth', label: '色温', min: -1, max: 1 },
  { key: 'fade', label: '褪色', min: 0, max: 1 },
];

export interface ImageFilterPreset {
  id: string;
  label: string;
  filter: ImageFilter;
}

export const IMAGE_FILTER_PRESETS: readonly ImageFilterPreset[] = [
  { id: 'none', label: '原图', filter: {} },
  { id: 'mono', label: '黑白', filter: { saturation: -1, contrast: 0.12 } },
  { id: 'vintage', label: '复古', filter: { saturation: -0.35, warmth: 0.35, fade: 0.25, contrast: -0.1 } },
  { id: 'cool', label: '冷调', filter: { warmth: -0.45, contrast: 0.05 } },
  { id: 'warm', label: '暖调', filter: { warmth: 0.45, saturation: 0.05 } },
  { id: 'vivid', label: '鲜艳', filter: { saturation: 0.45, contrast: 0.15 } },
  { id: 'drama', label: '高对比', filter: { contrast: 0.45, brightness: -0.05, saturation: -0.1 } },
  { id: 'faded', label: '褪色', filter: { fade: 0.45, contrast: -0.15, saturation: -0.2 } },
  { id: 'bright', label: '明亮', filter: { brightness: 0.2, contrast: -0.05 } },
  { id: 'night', label: '暗夜', filter: { brightness: -0.3, contrast: 0.25, warmth: -0.2, saturation: -0.2 } },
];

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** 规范化：每项夹在范围里、保留 2 位小数，0 不存；全是 0 时返回 undefined */
export function normalizeImageFilter(raw: unknown): ImageFilter | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const out: ImageFilter = {};
  for (const c of FILTER_CONTROLS) {
    const v = r[c.key];
    if (!finite(v)) continue;
    const x = Math.round(clamp(v, c.min, c.max) * 100) / 100;
    if (x !== 0) out[c.key] = x;
  }
  return Object.keys(out).length ? out : undefined;
}

/** 和这组数值完全一样的预设（滤镜画廊里高亮）；没调过色时是"原图" */
export function matchFilterPreset(f: ImageFilter | undefined): ImageFilterPreset | undefined {
  const n = normalizeImageFilter(f) ?? {};
  return IMAGE_FILTER_PRESETS.find((p) => FILTER_KEYS.every((k) => (p.filter[k] ?? 0) === (n[k] ?? 0)));
}

/** 调色后的一个颜色通道值（0～1）。拆出来是为了单元测试和以后给视频用 */
export function filterPixel(r: number, g: number, b: number, f: ImageFilter): [number, number, number] {
  const bright = f.brightness ?? 0, contrast = f.contrast ?? 0, sat = f.saturation ?? 0, warm = f.warmth ?? 0, fade = f.fade ?? 0;
  let c: [number, number, number] = [r, g, b];
  // 亮度：调亮时往白靠，调暗时按比例压暗（不会把暗部抬成灰）
  if (bright) c = c.map((x) => (bright > 0 ? x + (1 - x) * bright * 0.6 : x * (1 + bright * 0.6))) as typeof c;
  if (contrast) {
    const k = contrast > 0 ? 1 + contrast * 1.5 : 1 + contrast * 0.8;
    c = c.map((x) => (x - 0.5) * k + 0.5) as typeof c;
  }
  if (sat) {
    const lum = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
    c = c.map((x) => lum + (x - lum) * (1 + sat)) as typeof c;
  }
  if (warm) c = [c[0] + warm * 0.12, c[1] + warm * 0.03, c[2] - warm * 0.12];
  if (fade) c = c.map((x) => fade * 0.16 + x * (1 - fade * 0.32)) as typeof c;
  return [clamp(c[0], 0, 1), clamp(c[1], 0, 1), clamp(c[2], 0, 1)];
}

/** 对一块 RGBA 像素调色（直接改），透明度不变 */
export function applyImageFilter(data: Uint8ClampedArray, f: ImageFilter | undefined): void {
  const n = normalizeImageFilter(f);
  if (!n) return;
  // 每个通道 256 个值的结果只和那一个像素的三个通道有关，饱和度要三通道一起算，所以逐像素算
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    const [r, g, b] = filterPixel(data[i] / 255, data[i + 1] / 255, data[i + 2] / 255, n);
    data[i] = r * 255;
    data[i + 1] = g * 255;
    data[i + 2] = b * 255;
  }
}

/** 柔化边缘的上限（舞台单位） */
export const FEATHER_MAX = 2;
