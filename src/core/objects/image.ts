import type { ImageCrop, ImageObject } from '../model/types';

/**
 * 图片的裁剪和蒙版。全部是纯函数：界面（裁剪模式）、渲染、测试用同一套换算。
 *
 * 裁剪的存法见 ImageCrop：铺满框以后再放大 zoom 倍、框中心对准图片上的哪一点。
 * 画的时候换成"图片放在框的哪里"（placement），裁剪模式里拖图片、拖框边都是先改 placement 再换回 crop。
 *
 * 框坐标：原点在框的中心，单位和框一样（舞台单位），x 向右、y 向上（和 geometry.ts 的 toLocal 一致）。
 */

/** 最多放大到铺满框的几倍 */
export const IMAGE_ZOOM_MAX = 8;

/** 能当蒙版的形状（shapes.ts 里的 id）。箭头、对话框这类不像"相框"的不放进来 */
export const IMAGE_MASKS: readonly string[] = ['ellipse', 'triangle', 'diamond', 'pentagon', 'hexagon', 'octagon', 'parallelogram', 'star', 'heart'];
export const isImageMask = (v: unknown): v is string => typeof v === 'string' && IMAGE_MASKS.includes(v);

export interface Size {
  w: number;
  h: number;
}

/** 图片在框坐标里的位置：中心 (x, y) 和大小 */
export interface Placement {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const CENTER_CROP: ImageCrop = { x: 0.5, y: 0.5, zoom: 1 };

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const near = (a: number, b: number) => Math.abs(a - b) < 1e-4;

/** 是不是"居中铺满"（等于没有裁剪） */
export const isCenterCrop = (c: ImageCrop | undefined) => !c || (near(c.x, 0.5) && near(c.y, 0.5) && near(c.zoom, 1));

/** 只有 cover 才能裁剪（contain 是完整放下） */
export const canCrop = (o: Pick<ImageObject, 'fit'>) => o.fit !== 'contain';

/** 图片铺满框的缩放（框单位 / 图片像素） */
const coverScale = (frame: Size, nat: Size) => Math.max(frame.w / nat.w, frame.h / nat.h);

/** 让图片盖住整个框：图片中心最多偏到图片边和框边对齐 */
function cover(frame: Size, p: Placement): Placement {
  const mx = Math.max(0, (p.w - frame.w) / 2), my = Math.max(0, (p.h - frame.h) / 2);
  return { ...p, x: clamp(p.x, -mx, mx), y: clamp(p.y, -my, my) };
}

/** 按裁剪设置，图片在框里的位置（图片总是盖满整个框） */
export function imagePlacement(frame: Size, nat: Size, crop: ImageCrop = CENTER_CROP): Placement {
  const s = coverScale(frame, nat) * Math.max(1, crop.zoom);
  const w = nat.w * s, h = nat.h * s;
  return cover(frame, { x: (0.5 - crop.x) * w, y: (crop.y - 0.5) * h, w, h });
}

/** placement 换回裁剪设置（先保证盖满框）；居中铺满时返回 undefined，不存进文档 */
export function cropOf(frame: Size, nat: Size, placement: Placement): ImageCrop | undefined {
  const k = coverScale(frame, nat);
  const zoom = clamp(placement.w / nat.w / k, 1, IMAGE_ZOOM_MAX);
  const w = nat.w * k * zoom, h = nat.h * k * zoom;
  const p = cover(frame, { ...placement, w, h });
  const crop = { x: round(0.5 - p.x / w), y: round(0.5 + p.y / h), zoom: round(zoom) };
  return isCenterCrop(crop) ? undefined : crop;
}

const round = (v: number) => Math.round(v * 10000) / 10000;

/** 拖动图片：在框里平移 d（框坐标），拖到边就停 */
export function panCrop(frame: Size, nat: Size, crop: ImageCrop | undefined, d: [number, number]): ImageCrop | undefined {
  const p = imagePlacement(frame, nat, crop);
  return cropOf(frame, nat, { ...p, x: p.x + d[0], y: p.y + d[1] });
}

/**
 * 改放大倍数：框里的某一点 anchor（框坐标，缺省是中心）保持不动，和地图缩放的手感一样。
 * 缩小到铺满时自动回到能盖满框的位置。
 */
export function zoomCrop(frame: Size, nat: Size, crop: ImageCrop | undefined, zoom: number, anchor: [number, number] = [0, 0]): ImageCrop | undefined {
  const p = imagePlacement(frame, nat, crop);
  const z = clamp(zoom, 1, IMAGE_ZOOM_MAX);
  const k = (coverScale(frame, nat) * z * nat.w) / p.w;
  return cropOf(frame, nat, {
    x: anchor[0] + (p.x - anchor[0]) * k,
    y: anchor[1] + (p.y - anchor[1]) * k,
    w: p.w * k,
    h: p.h * k,
  });
}

/** 画图时从原图上取哪一块（原图像素，左上角起）：和 imagePlacement 是同一件事的另一种说法 */
export function cropSource(frame: Size, nat: Size, crop?: ImageCrop): { sx: number; sy: number; sw: number; sh: number } {
  const p = imagePlacement(frame, nat, crop);
  const s = p.w / nat.w;
  return { sx: (p.w / 2 - frame.w / 2 - p.x) / s, sy: (p.h / 2 - frame.h / 2 + p.y) / s, sw: frame.w / s, sh: frame.h / s };
}

/** 规范化：数值夹进范围，居中铺满不存 */
export function normalizeCrop(raw: unknown): ImageCrop | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  if (![r.x, r.y, r.zoom].every((v) => typeof v === 'number' && Number.isFinite(v))) return undefined;
  const crop = { x: round(clamp(r.x as number, 0, 1)), y: round(clamp(r.y as number, 0, 1)), zoom: round(clamp(r.zoom as number, 1, IMAGE_ZOOM_MAX)) };
  return isCenterCrop(crop) ? undefined : crop;
}
