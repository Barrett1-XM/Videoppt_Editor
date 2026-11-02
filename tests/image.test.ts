import { describe, expect, it } from 'vitest';
import type { ImageObject } from '../src/core/model/types';
import { patchObject } from '../src/core/commands';
import {
  IMAGE_ZOOM_MAX, createImage, cropOf, cropResize, cropSource, imagePlacement, isCenterCrop, normalizeObject, objectBox, panCrop, scaleObject,
  zoomCrop,
} from '../src/core/objects';

/** 一张 2000×1000 的横图放进 4×4 的方框：铺满时高度正好，左右各裁掉一部分 */
const nat = { w: 2000, h: 1000 };
const frame = { w: 4, h: 4 };

function image(patch: Partial<ImageObject> = {}): ImageObject {
  return { ...createImage('data:image/png;base64,x', 2000, 1000), x: 0, y: 0, w: 4, h: 4, ...patch };
}

describe('图片裁剪：换算', () => {
  it('没有裁剪 = 居中铺满：图片正好盖住框，多出来的两边一样多', () => {
    const p = imagePlacement(frame, nat);
    expect(p).toEqual({ x: 0, y: 0, w: 8, h: 4 });
    const src = cropSource(frame, nat);
    expect(src.sx).toBeCloseTo(500, 6);
    expect(src.sy).toBeCloseTo(0, 6);
    expect(src.sw).toBeCloseTo(1000, 6);
    expect(src.sh).toBeCloseTo(1000, 6);
  });

  it('放大 2 倍、对准左上角：取的是原图左上的那一块', () => {
    const src = cropSource(frame, nat, { x: 0, y: 0, zoom: 2 });
    expect(src).toEqual({ sx: 0, sy: 0, sw: 500, sh: 500 });
  });

  it('拖图片：平移，拖到边就停，图片总是盖满框', () => {
    // 往右拖 1：看到的是更左边的部分
    const c = panCrop(frame, nat, undefined, [1, 0])!;
    expect(imagePlacement(frame, nat, c).x).toBeCloseTo(1, 6);
    expect(c.x).toBeLessThan(0.5);
    // 往右拖很远：停在图片左边和框左边对齐
    const far = panCrop(frame, nat, undefined, [99, 0])!;
    expect(imagePlacement(frame, nat, far).x).toBeCloseTo(2, 6);
    // 竖着已经正好铺满，上下拖不动，等于没裁剪
    expect(panCrop(frame, nat, undefined, [0, 3])).toBeUndefined();
  });

  it('缩放以鼠标点为中心：那一点下面还是图片的同一个位置；不能小于铺满', () => {
    const anchor: [number, number] = [1, 1];
    const before = imagePlacement(frame, nat);
    const c = zoomCrop(frame, nat, undefined, 2, anchor)!;
    const after = imagePlacement(frame, nat, c);
    // anchor 在图片上的相对位置不变
    const rel = (p: typeof before) => [(anchor[0] - (p.x - p.w / 2)) / p.w, ((p.y + p.h / 2) - anchor[1]) / p.h];
    expect(rel(after)[0]).toBeCloseTo(rel(before)[0], 6);
    expect(rel(after)[1]).toBeCloseTo(rel(before)[1], 6);
    // 缩小到底就是铺满（横向还有余地，取景位置保留）
    expect(zoomCrop(frame, nat, c, 0.3)!.zoom).toBe(1);
    expect(zoomCrop(frame, nat, { x: 0.5, y: 0.5, zoom: 3 }, 0.3)).toBeUndefined();
    expect(zoomCrop(frame, nat, undefined, 99)!.zoom).toBe(IMAGE_ZOOM_MAX);
  });

  it('crop 和 placement 互相换算不走样', () => {
    const crop = { x: 0.3, y: 0.6, zoom: 1.5 };
    expect(cropOf(frame, nat, imagePlacement(frame, nat, crop))).toEqual(crop);
    expect(isCenterCrop(cropOf(frame, nat, imagePlacement(frame, nat)))).toBe(true);
  });
});

describe('图片裁剪：拖框边', () => {
  it('图片不动、框缩小：右边往里拖 1，框变窄，中心左移，看到的还是原来那部分', () => {
    const o = image();
    const box = objectBox(o);
    const r = cropResize(box, nat, o.crop, 'e', [1, 0]);
    expect(r.w).toBeCloseTo(3, 6);
    expect(r.h).toBeCloseTo(4, 6);
    expect(r.x).toBeCloseTo(-0.5, 6);
    // 图片在舞台上的位置不变：新框里图片中心 = 旧中心 - 框中心的移动
    const p = imagePlacement(r, nat, r.crop);
    expect(p.x + r.x).toBeCloseTo(0, 4);
    expect(p.w).toBeCloseTo(8, 4);
  });

  it('框不能拖出图片', () => {
    const o = image();
    const r = cropResize(objectBox(o), nat, o.crop, 'n', [0, 50]);
    expect(r.h).toBeCloseTo(4, 6); // 竖着本来就到图片边了
    const wide = cropResize(objectBox(o), nat, o.crop, 'e', [50, 0]);
    expect(wide.w).toBeCloseTo(6, 6); // 右边最多拖到图片右边（图片宽 8，中心在 0）
  });

  it('旋转过的图片：按图片自己的方向裁', () => {
    const o = image({ rotation: 90 });
    // 转了 90°（顺时针），图片自己的"右边"朝下
    const r = cropResize(objectBox(o), nat, o.crop, 'e', [0, -1]);
    expect(r.w).toBeCloseTo(3, 6);
    expect(r.y).toBeCloseTo(0.5, 6);
    expect(r.x).toBeCloseTo(0, 6);
  });
});

describe('图片：数据规则', () => {
  it('裁剪只对铺满有效，居中铺满不存，数值夹进范围', () => {
    expect((normalizeObject(image({ crop: { x: 0.2, y: 0.5, zoom: 2 } })) as ImageObject).crop).toEqual({ x: 0.2, y: 0.5, zoom: 2 });
    expect((normalizeObject(image({ crop: { x: 0.5, y: 0.5, zoom: 1 } })) as ImageObject).crop).toBeUndefined();
    expect((normalizeObject(image({ fit: 'contain', crop: { x: 0, y: 0, zoom: 2 } })) as ImageObject).crop).toBeUndefined();
    expect((normalizeObject(image({ crop: { x: -3, y: 9, zoom: 99 } })) as ImageObject).crop).toEqual({ x: 0, y: 1, zoom: IMAGE_ZOOM_MAX });
  });

  it('蒙版：认识的形状才留下；有蒙版时圆角不存', () => {
    expect((normalizeObject(image({ mask: 'ellipse', radius: 0.3 })) as ImageObject)).toMatchObject({ mask: 'ellipse' });
    expect((normalizeObject(image({ mask: 'ellipse', radius: 0.3 })) as ImageObject).radius).toBeUndefined();
    expect((normalizeObject(image({ mask: 'arrow-right' })) as ImageObject).mask).toBeUndefined();
    expect((patchObject(image({ mask: 'star' }), { mask: undefined }) as ImageObject).mask).toBeUndefined();
  });

  it('整体缩放不改变裁剪（裁剪按比例存）', () => {
    const o = image({ crop: { x: 0.2, y: 0.5, zoom: 2 } });
    expect((scaleObject(o, 0.5, [0, 0]) as ImageObject).crop).toEqual(o.crop);
  });
});
