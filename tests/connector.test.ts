import { describe, expect, it } from 'vitest';
import type { LineObject, ShapeObject, Slide, SlideObject } from '../src/core/model/types';
import { EditorStore } from '../src/core/store/EditorStore';
import { samplePresentation } from '../src/core/io/samples';
import { insertObjects, removeObjects, setItemPositions, updateObject } from '../src/core/commands';
import {
  anchorPoint, cloneObjects, connectorEnds, createLine, createShape, facingSide, lineEnds, normalizeObject, objectBox, objectRef, routeConnectors,
} from '../src/core/objects';
import { normalizePresentation } from '../src/core/model/validate';

const shape = (id: string, x: number, y: number, rotation?: number): ShapeObject => ({ ...createShape('rect'), id, x, y, w: 2, h: 1, ...(rotation ? { rotation } : {}) });
const arrow = (from?: string, to?: string): LineObject => {
  const l: LineObject = { ...createLine('arrow'), id: 'L' };
  if (from) l.from = { id: from, side: 'auto' };
  if (to) l.to = { id: to, side: 'auto' };
  return l;
};
// 角度存到 0.1°，端点和边之间有不到 0.005 的误差（1080p 下不到 1 像素）
const close = (a: number[], b: number[]) => a.forEach((v, i) => expect(v).toBeCloseTo(b[i], 2));
const lineOf = (objects: SlideObject[]) => objects.find((o) => o.id === 'L') as LineObject;

describe('连接线：几何', () => {
  it('接点在边的中点，跟着元素旋转', () => {
    const box = objectBox(shape('a', 0, 0));
    close(anchorPoint(box, 'e'), [1, 0]);
    close(anchorPoint(box, 'n'), [0, 0.5]);
    close(anchorPoint(objectBox(shape('a', 0, 0, 90)), 'e'), [0, -1]); // 顺时针转 90°，右边朝下
  });

  it('自动选边：朝着另一端', () => {
    const box = objectBox(shape('a', 0, 0));
    expect(facingSide(box, [5, 0.2])).toBe('e');
    expect(facingSide(box, [-5, 1])).toBe('w');
    expect(facingSide(box, [0.3, 4])).toBe('n');
  });

  it('两端都接上：从左边元素的右边连到右边元素的左边', () => {
    const objects = [shape('a', -3, 0), shape('b', 3, 0), arrow('a', 'b')];
    const find = (id: string) => objects.find((o) => o.id === id);
    const [p, q] = connectorEnds(lineOf(objects), find);
    close(p, [-2, 0]);
    close(q, [2, 0]);
    const routed = lineOf(routeConnectors(objects));
    close(lineEnds(routed).flat(), [-2, 0, 2, 0]);
  });

  it('元素移到另一侧时自动换边', () => {
    const objects = [shape('a', 0, 0), shape('b', 0, -3), arrow('a', 'b')];
    const [p, q] = lineEnds(lineOf(routeConnectors(objects)));
    close(p, [0, -0.5]);
    close(q, [0, -2.5]);
  });

  it('只接了一端：另一端留在原处', () => {
    const line = { ...arrow(undefined, 'b'), x: -2, y: 0, w: 2 };
    const [p] = lineEnds(line);
    const routed = lineOf(routeConnectors([shape('b', 3, 0), line]));
    close(lineEnds(routed)[0], p);
    close(lineEnds(routed)[1], [2, 0]);
  });

  it('接的元素不在了、或者不能接（文本框）：那一端断开，线留在原处', () => {
    const line = arrow('gone', 'b');
    const out = lineOf(routeConnectors([shape('b', 3, 0), line]));
    expect(out.from).toBeUndefined();
    expect(out.to).toEqual({ id: 'b', side: 'auto' });
    expect(routeConnectors([shape('a', 0, 0)])).toEqual([shape('a', 0, 0)]);
  });

  it('没有变化时返回原数组', () => {
    const objects = routeConnectors([shape('a', -3, 0), shape('b', 3, 0), arrow('a', 'b')]);
    expect(routeConnectors(objects)).toBe(objects);
  });
});

describe('连接线：编辑', () => {
  const setup = () => {
    const store = new EditorStore(samplePresentation());
    const slide = store.getState().doc.slides[0];
    store.dispatch(insertObjects(slide.id, [shape('a', -3, 0), shape('b', 3, 0), arrow('a', 'b')]));
    const objects = () => (store.getState().doc.slides[0] as Slide).objects!;
    return { store, slideId: slide.id, objects };
  };

  it('插入时就摆好；移动形状时线跟着走', () => {
    const { store, slideId, objects } = setup();
    close(lineEnds(lineOf(objects())).flat(), [-2, 0, 2, 0]);
    store.dispatch(setItemPositions(slideId, { [objectRef('b')]: [3, 2] }));
    const [, q] = lineEnds(lineOf(objects()));
    close(q, [2, 2]);
  });

  it('单独拖动连接线时断开；和两端的元素一起拖时不断开', () => {
    const { store, slideId, objects } = setup();
    store.dispatch(setItemPositions(slideId, { [objectRef('L')]: [0, 1], [objectRef('a')]: [-3, 1] }));
    expect(lineOf(objects()).from).toBeDefined();
    expect(lineOf(objects()).to).toBeUndefined();
  });

  it('删除接的元素后线还在，那一端断开；改大小时跟着走', () => {
    const { store, slideId, objects } = setup();
    store.dispatch(updateObject(slideId, 'a', { w: 4 }));
    close(lineEnds(lineOf(objects()))[0], [-1, 0]);
    store.dispatch(removeObjects(slideId, ['a']));
    expect(lineOf(objects()).from).toBeUndefined();
  });

  it('复制：一起复制的接到副本上，没一起复制的断开', () => {
    const objects = [shape('a', -3, 0), shape('b', 3, 0), arrow('a', 'b')];
    const both = cloneObjects(objects);
    const copy = both.find((o) => o.kind === 'line') as LineObject;
    expect(copy.from!.id).toBe(both[0].id);
    expect(copy.to!.id).toBe(both[1].id);
    const alone = cloneObjects([objects[2]])[0] as LineObject;
    expect(alone.from).toBeUndefined();
    expect(alone.to).toBeUndefined();
  });

  it('打开文件时校验：接的边不认识按自动，接的元素不在了就断开', () => {
    expect((normalizeObject({ ...arrow('a'), from: { id: 'a', side: 'x' } }) as LineObject).from).toEqual({ id: 'a', side: 'auto' });
    const raw = samplePresentation();
    raw.slides[0] = { ...raw.slides[0], objects: [shape('b', 3, 0), arrow('gone', 'b')] };
    const doc = normalizePresentation(raw);
    const line = doc.slides[0].objects!.find((o) => o.kind === 'line') as LineObject;
    expect(line.from).toBeUndefined();
    close(lineEnds(line)[1], [2, 0]);
  });
});
