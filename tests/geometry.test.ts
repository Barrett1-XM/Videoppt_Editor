import { describe, expect, it } from 'vitest';
import { boundsOf, boxCorners, groupScale, lineEnds, lineFromEnds, resizeBox, rotationAt, toLocal, toWorld, type Box } from '../src/core/objects/geometry';
import { alignRects, distributeRects, unionRect } from '../src/core/objects/arrange';

const box = (o: Partial<Box> = {}): Box => ({ x: 0, y: 0, w: 4, h: 2, rotation: 0, ...o });
const close = (a: number[], b: number[]) => a.forEach((v, i) => expect(v).toBeCloseTo(b[i], 6));

describe('元素几何', () => {
  it('局部坐标和舞台坐标互逆；顺时针旋转 90° 时右边朝下', () => {
    const b = box({ x: 1, y: 2, rotation: 90 });
    close(toWorld(b, [1, 0]), [1, 1]);
    close(toLocal(b, toWorld(b, [0.3, -0.7])), [0.3, -0.7]);
  });

  it('拖右下角：左上角不动', () => {
    const r = resizeBox(box(), 'se', [3, -2]);
    close([r.x, r.y, r.w, r.h], [0.5, -0.5, 5, 3]);
  });

  it('拖右边：只改宽度，左边不动', () => {
    const r = resizeBox(box(), 'e', [4, 5]);
    close([r.x, r.y, r.w, r.h], [1, 0, 6, 2]);
  });

  it('旋转后拖手柄，按元素自身的方向改大小', () => {
    // 顺时针 90°：元素的"右边"在画面下方
    const r = resizeBox(box({ rotation: 90 }), 'e', [0, -4]);
    close([r.x, r.y, r.w, r.h], [0, -1, 6, 2]);
  });

  it('保持比例：取放大更多的方向；不会小于最小尺寸', () => {
    const r = resizeBox(box(), 'ne', [6, 1.5], { keepAspect: true });
    close([r.w, r.h], [8, 4]);
    const tiny = resizeBox(box(), 'se', [-10, 10], { minSize: 0.1 });
    close([tiny.w, tiny.h], [0.1, 0.1]);
  });

  it('旋转角度：正右方 90°，靠近 45° 整数倍时吸附，按步长取整', () => {
    expect(rotationAt(box(), [3, 0])).toBe(90);
    expect(rotationAt(box(), [1, 1.02])).toBe(45);
    expect(rotationAt(box(), [-1, 0.2], 15)).toBe(-75);
  });
});

describe('对齐和分布', () => {
  const rects = [{ x: 0.1, y: 0.1, w: 0.2, h: 0.1 }, { x: 0.5, y: 0.3, w: 0.1, h: 0.2 }];

  it('多个东西相对共同包围框对齐', () => {
    expect(alignRects(rects, 'left')).toEqual([[0, 0], [-0.4, 0]]);
    const d = alignRects(rects, 'bottom');
    expect(d[0][1]).toBeCloseTo(0.3);
    expect(d[1][1]).toBeCloseTo(0);
  });

  it('只有一个时相对画面对齐', () => {
    const [[dx, dy]] = alignRects([rects[0]], 'hcenter');
    expect(dx).toBeCloseTo(0.3);
    expect(dy).toBe(0);
  });

  it('等距分布：两端不动，中间的边缘间距相等（大小不同也均匀）', () => {
    const list = [{ x: 0, y: 0, w: 0.1, h: 0.1 }, { x: 0.15, y: 0, w: 0.3, h: 0.1 }, { x: 0.9, y: 0, w: 0.1, h: 0.1 }];
    const d = distributeRects(list, 'horizontal');
    expect(d[0]).toEqual([0, 0]);
    expect(d[2]).toEqual([0, 0]);
    expect(list[1].x + d[1][0]).toBeCloseTo(0.35);
    expect(distributeRects(list.slice(0, 2), 'vertical')).toEqual([[0, 0], [0, 0]]);
    expect(unionRect(list)).toEqual({ x: 0, y: 0, w: 1, h: 0.1 });
  });
});

describe('线条端点和整体缩放', () => {
  it('端点和位置、长度、角度可以互相换算', () => {
    const line = { x: 1, y: 2, w: 4, rotation: 30 };
    const [a, b] = lineEnds(line);
    const back = lineFromEnds(a, b, 1);
    expect(back.x).toBeCloseTo(1);
    expect(back.y).toBeCloseTo(2);
    expect(back.w).toBeCloseTo(4);
    expect(back.rotation).toBeCloseTo(30);
  });

  it('拖端点时靠近水平就吸附成水平，起点不动', () => {
    const l = lineFromEnds([0, 0], [3, 0.1]);
    expect(l.rotation).toBe(0);
    const [a] = lineEnds(l);
    expect(a[0]).toBeCloseTo(0);
    expect(a[1]).toBeCloseTo(0);
  });

  it('顺时针为正：终点在右下方是正角度', () => {
    expect(lineFromEnds([0, 0], [1, -1]).rotation).toBeCloseTo(45);
  });

  it('拖外接框的角整体缩放：对角固定', () => {
    const bounds = boxCorners({ x: 0, y: 0, w: 4, h: 2, rotation: 0 });
    const b = boundsOf(bounds);
    const { origin, k } = groupScale(b, 'se', [4, -2]);
    expect(origin).toEqual([-2, 1]);
    expect(k).toBeCloseTo(1.5);
  });
});
