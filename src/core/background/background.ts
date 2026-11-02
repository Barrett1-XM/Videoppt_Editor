import type { ColorValue, SlideBackground } from '../model/types';
import { normalizeColor } from '../objects/colors';

/**
 * 页面背景（Slide.background）：纯色、渐变或图片，盖掉画面风格的背景。
 * 文字颜色仍然跟着画面风格走，所以图片背景可以"压暗"：盖一层风格自己的底色
 * （深色风格是变暗，浅色风格是变亮），文字始终看得清。
 */

export type BackgroundKind = SlideBackground['kind'];

export const BACKGROUND_KINDS: readonly { id: BackgroundKind; label: string }[] = [
  { id: 'color', label: '纯色' },
  { id: 'gradient', label: '渐变' },
  { id: 'image', label: '图片' },
];

/** 压暗最多盖多少（再多图片就看不见了） */
export const BACKGROUND_DIM_MAX = 0.9;
/** 新放上去的图片背景缺省压暗多少：大多数照片直接当背景时字都不好认 */
export const BACKGROUND_DIM_DEFAULT = 0.35;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const round3 = (v: number) => Math.round(v * 1000) / 1000;

/** 换背景种类时的起始样子；颜色从风格出发（主题色），用户再改 */
export function defaultBackground(kind: 'color' | 'gradient'): SlideBackground {
  return kind === 'color' ? { kind: 'color', color: 'accent' } : { kind: 'gradient', from: 'accent', to: '#000000' };
}

/** 渐变方向的角度规范到 0～359 */
const normalizeAngle = (v: number) => ((Math.round(v) % 360) + 360) % 360;

/** 规范化：不认识、缺东西的整个丢掉（显示风格背景），数值夹进范围，缺省值不存 */
export function normalizeBackground(raw: unknown): SlideBackground | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  let out: SlideBackground | undefined;
  switch (r.kind) {
    case 'color': {
      const color = normalizeColor(r.color);
      if (color) out = { kind: 'color', color };
      break;
    }
    case 'gradient': {
      const from = normalizeColor(r.from), to = normalizeColor(r.to);
      if (from && to) {
        out = { kind: 'gradient', from, to };
        if (finite(r.angle) && normalizeAngle(r.angle) !== 0) out.angle = normalizeAngle(r.angle);
      }
      break;
    }
    case 'image': {
      if (typeof r.src === 'string' && r.src) {
        out = { kind: 'image', src: r.src };
        if (finite(r.dim) && r.dim > 0) out.dim = round3(clamp(r.dim, 0, BACKGROUND_DIM_MAX));
        if (finite(r.blur) && r.blur > 0) out.blur = round3(clamp(r.blur, 0, 1));
      }
      break;
    }
  }
  if (out && r.decor === false) out.decor = false;
  return out;
}

/** 背景里用到的颜色（换主题色时预览、测试用） */
export function backgroundColors(bg: SlideBackground): ColorValue[] {
  switch (bg.kind) {
    case 'color': return [bg.color];
    case 'gradient': return [bg.from, bg.to];
    case 'image': return [];
  }
}

/** 渐变方向换成单位向量（画面坐标，y 向下）：0° 从上到下，90° 从左到右 */
export function gradientVector(angle = 0): [number, number] {
  const a = (angle * Math.PI) / 180;
  return [Math.sin(a), Math.cos(a)];
}
