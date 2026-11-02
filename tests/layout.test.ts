import { describe, expect, it } from 'vitest';
import {
  normalizeLayout, normalizeLayouts, patchLayout, resolveLayout, sameLayout, setLayoutIn, SCALE_MAX,
  collectTargets, snapRect, STAGE_TARGETS,
} from '../src/core/layout';

describe('元素布局数据', () => {
  it('缺省字段解析成默认值', () => {
    expect(resolveLayout(undefined)).toEqual({ dx: 0, dy: 0, scale: 1, hidden: false });
    expect(resolveLayout({ dx: 1 })).toEqual({ dx: 1, dy: 0, scale: 1, hidden: false });
  });

  it('规范化：去掉默认值、夹紧范围、丢掉非法值、保留 3 位小数', () => {
    expect(normalizeLayout({ dx: 0, dy: 0, scale: 1, hidden: false })).toBeUndefined();
    expect(normalizeLayout({ dx: 0.12345, scale: 99, hidden: 'yes', dy: NaN })).toEqual({ dx: 0.123, scale: SCALE_MAX });
    expect(normalizeLayout('乱写')).toBeUndefined();
  });

  it('patch 只改给出的字段', () => {
    expect(patchLayout({ dx: 1, scale: 2 }, { dy: 3 })).toEqual({ dx: 1, dy: 3, scale: 2 });
    expect(patchLayout({ dx: 1 }, { dx: 0 })).toBeUndefined();
  });

  it('布局表只保留效果声明过的元素', () => {
    expect(normalizeLayouts({ title: { dx: 1 }, ghost: { dx: 1 }, subtitle: {} }, ['title', 'subtitle'])).toEqual({ title: { dx: 1 } });
    expect(normalizeLayouts({ ghost: { dx: 1 } }, ['title'])).toBeUndefined();
  });

  it('替换表里的一项，空表变成 undefined', () => {
    expect(setLayoutIn(undefined, 'title', { dx: 1 })).toEqual({ title: { dx: 1 } });
    expect(setLayoutIn({ title: { dx: 1 } }, 'title', undefined)).toBeUndefined();
  });

  it('等价比较忽略写法差异', () => {
    expect(sameLayout(undefined, { dx: 0, scale: 1 })).toBe(true);
    expect(sameLayout({ dx: 1 }, { dx: 1.0001 })).toBe(true); // 3 位小数以内视为相同
    expect(sameLayout({ dx: 1 }, { dx: 1.1 })).toBe(false);
  });
});

describe('拖动吸附', () => {
  const th = { x: 0.01, y: 0.01 };

  it('靠近画面中线时吸附过去', () => {
    const r = snapRect({ x: 0.296, y: 0.2, w: 0.4, h: 0.1 }, STAGE_TARGETS, th);
    expect(r.dx).toBeCloseTo(0.004);
    expect(r.guides.x).toEqual([0.5]);
  });

  it('离得远不吸附', () => {
    const r = snapRect({ x: 0.2, y: 0.2, w: 0.1, h: 0.1 }, STAGE_TARGETS, th);
    expect(r).toEqual({ dx: 0, dy: 0, guides: { x: [], y: [] }, spacing: [] });
  });

  it('可以和其他元素的边对齐，且取最近的线', () => {
    const targets = collectTargets([{ x: 0.3, y: 0.6, w: 0.2, h: 0.1 }]);
    const r = snapRect({ x: 0.305, y: 0.31, w: 0.1, h: 0.1 }, targets, th);
    expect(r.dx).toBeCloseTo(-0.005); // 左边对齐另一个元素的左边
    expect(r.guides.x).toContain(0.3);
  });
});

describe('等距吸附', () => {
  const th = { x: 0.01, y: 0.01 };
  const row = [{ x: 0.1, y: 0.4, w: 0.1, h: 0.1 }, { x: 0.3, y: 0.4, w: 0.1, h: 0.1 }];

  it('同一行里接着排，和已有的间距一样大', () => {
    // 已有间距 0.1；拖到 0.505 附近，应吸到 0.5（和左边邻居也隔 0.1）
    const r = snapRect({ x: 0.505, y: 0.4, w: 0.1, h: 0.1 }, { x: [], y: [] }, th, row);
    expect(r.dx).toBeCloseTo(-0.005);
    expect(r.spacing).toHaveLength(1);
    expect(r.spacing[0].axis).toBe('x');
    expect(r.spacing[0].gaps.map((g) => +(g.to - g.from).toFixed(6))).toEqual([0.1, 0.1]);
  });

  it('放在两个东西的正中间', () => {
    const r = snapRect({ x: 0.253, y: 0.42, w: 0.06, h: 0.05 }, { x: [], y: [] }, th, [row[0], { x: 0.36, y: 0.4, w: 0.1, h: 0.1 }]);
    expect(r.dx).toBeCloseTo(-0.003);
    expect(r.spacing[0].gaps).toHaveLength(2);
  });

  it('不在同一行的东西不参与；离得远不吸附', () => {
    const r = snapRect({ x: 0.505, y: 0.8, w: 0.1, h: 0.1 }, { x: [], y: [] }, th, row);
    expect(r.spacing).toEqual([]);
    const far = snapRect({ x: 0.55, y: 0.4, w: 0.1, h: 0.1 }, { x: [], y: [] }, th, row);
    expect(far.dx).toBe(0);
  });
});
