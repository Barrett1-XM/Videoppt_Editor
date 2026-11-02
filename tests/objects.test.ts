import { describe, expect, it } from 'vitest';
import { EditorStore } from '../src/core/store/EditorStore';
import { samplePresentation } from '../src/core/io/samples';
import { parseProject, serializeProject } from '../src/core/io/projectFile';
import { migrate } from '../src/core/model/migrate';
import { SCHEMA_VERSION, type ShapeObject, type SlideObject, type TextObject } from '../src/core/model/types';
import {
  duplicateObjects, groupObjects, insertObjects, removeObjects, reorderObjects, replaceObjects, setItemMotion, setItemPositions,
  ungroupObjects, updateObject, changeSlideEffect, duplicateSlide,
} from '../src/core/commands';
import {
  MAX_OBJECTS, SHAPES, cloneObjects, createIcon, createImage, createLine, createShape, createText, expandGroups, itemPosition,
  normalizeObject, normalizeObjects, objectRef, scaleObject, shapePath, slideItems,
} from '../src/core/objects';
import { ICONS, ICON_GROUPS, findIcon, searchIcons } from '../src/core/icons';
import { richFromPlain } from '../src/core/richtext';

const fresh = () => new EditorStore(samplePresentation());
const slideOf = (s: EditorStore) => s.getState().doc.slides[0];
const objectsOf = (s: EditorStore) => slideOf(s).objects ?? [];

/** 在第一页插入几个元素，返回它们（规范化后的样子） */
function withObjects(s: EditorStore, ...objects: SlideObject[]) {
  s.dispatch(insertObjects(slideOf(s).id, objects));
  return objectsOf(s);
}

describe('自由元素：数据规则', () => {
  it('新建的每种元素都是合法的，规范化不改变它们', () => {
    const made = [createText('title'), createText('body'), createShape('round-rect'), createLine('arrow'), createImage('data:image/png;base64,AA', 1600, 900), createIcon('rocket')];
    for (const o of made) expect(normalizeObject(o)).toEqual(o);
  });

  it('非法的元素整个丢掉：种类、形状、图标不认识，或缺少必需的内容', () => {
    expect(normalizeObject({ kind: 'video', x: 0, y: 0, w: 1 })).toBeUndefined();
    expect(normalizeObject({ ...createShape('rect'), shape: '不存在' })).toBeUndefined();
    expect(normalizeObject({ ...createIcon('rocket'), icon: '不存在' })).toBeUndefined();
    expect(normalizeObject({ ...createImage('x', 1, 1), src: '' })).toBeUndefined();
    expect(normalizeObject({ ...createLine(), stroke: { color: 'red', width: 0.1 } })).toBeUndefined();
  });

  it('数值夹紧、角度规范到 ±180°、缺省值不存', () => {
    const o = normalizeObject({ ...createShape('rect'), w: 999, h: -1, rotation: 270, opacity: 1, fill: 'accent', locked: false }) as ShapeObject;
    expect(o.w).toBe(40);
    expect(o.h).toBe(0.05);
    expect(o.rotation).toBe(-90);
    expect(o).not.toHaveProperty('opacity');
    expect(o).not.toHaveProperty('fill');
    expect(o).not.toHaveProperty('locked');
  });

  it('文字样式：字号夹紧、字重取整到百、等于缺省的不存', () => {
    const t = normalizeObject({ ...createText('body'), style: { size: 99, weight: 650, align: 'left', color: '#FF0000', lineHeight: 1.4 } }) as TextObject;
    expect(t.style).toEqual({ size: 4, weight: 700, color: '#ff0000' });
  });

  it('一页最多 MAX_OBJECTS 个，重复的 id 换新，只剩一个成员的组合解散', () => {
    const a = { ...createShape('rect'), group: 'g' };
    const list = normalizeObjects([a, { ...a }, ...Array.from({ length: MAX_OBJECTS + 5 }, () => createShape('rect'))])!;
    expect(list).toHaveLength(MAX_OBJECTS);
    expect(new Set(list.map((o) => o.id)).size).toBe(MAX_OBJECTS);
    expect(normalizeObjects([{ ...createShape('rect'), group: 'lonely' }])![0]).not.toHaveProperty('group');
  });

  it('旧文件（v5）升级到 v6，自由元素随工程文件保存和读回', () => {
    const s = fresh();
    withObjects(s, createText('title'), createShape('star'));
    const doc = s.getState().doc;
    expect(parseProject(serializeProject(doc))).toEqual(doc);
    const v5 = { ...structuredClone(doc), schemaVersion: 5 } as Record<string, unknown>;
    for (const sl of v5.slides as Record<string, unknown>[]) delete sl.objects;
    expect(migrate(v5).schemaVersion).toBe(SCHEMA_VERSION);
  });
});

describe('自由元素：命令', () => {
  it('插入后选中新元素，可以撤销', () => {
    const s = fresh();
    const [t] = withObjects(s, createText('title'));
    expect(s.getState().selection).toEqual([objectRef(t.id)]);
    s.undo();
    expect(slideOf(s).objects).toBeUndefined();
  });

  it('文本框可以拉高（h），拉回和文字一样高时去掉 h', () => {
    const s = fresh();
    const [t] = withObjects(s, createText('body'));
    s.dispatch(updateObject(slideOf(s).id, t.id, { h: 2 }));
    expect((objectsOf(s)[0] as TextObject).h).toBe(2);
    s.dispatch(updateObject(slideOf(s).id, t.id, { h: undefined }));
    expect(objectsOf(s)[0]).not.toHaveProperty('h');
  });

  it('修改：合并文字样式；不属于这种元素的字段丢掉；没变化不进历史', () => {
    const s = fresh();
    const [t] = withObjects(s, createText('body'));
    s.dispatch(updateObject(slideOf(s).id, t.id, { style: { color: 'accent' }, fill: '#ff0000' }));
    const after = objectsOf(s)[0] as TextObject;
    expect(after.style).toEqual({ size: 0.24, color: 'accent' });
    expect(after).not.toHaveProperty('fill');
    const rev = s.getState().revision;
    s.dispatch(updateObject(slideOf(s).id, t.id, { style: { color: 'accent' } }));
    expect(s.getState().revision).toBe(rev);
  });

  it('连续修改（拖动）合并成一步撤销', () => {
    const s = fresh();
    const [o] = withObjects(s, createShape('rect'));
    const id = slideOf(s).id;
    for (let i = 1; i <= 5; i++) s.dispatch(setItemPositions(id, { [objectRef(o.id)]: [i, 0] }, '移动', 'drag'));
    s.sealHistory();
    expect(objectsOf(s)[0].x).toBe(5);
    s.undo();
    expect(objectsOf(s)[0].x).toBe(0);
  });

  it('同一个命令可以同时移动效果元素和自由元素', () => {
    const s = fresh();
    const [o] = withObjects(s, createShape('rect'));
    const sl = slideOf(s);
    s.dispatch(setItemPositions(sl.id, { title: [1, 0.5], [objectRef(o.id)]: [-2, 1] }));
    expect(itemPosition(slideOf(s), 'title')).toEqual([1, 0.5]);
    expect(itemPosition(slideOf(s), objectRef(o.id))).toEqual([-2, 1]);
  });

  it('删除后取消选择；删到组里只剩一个时组合解散', () => {
    const s = fresh();
    const list = withObjects(s, createShape('rect'), createShape('ellipse'));
    const id = slideOf(s).id;
    s.dispatch(groupObjects(id, list.map((o) => o.id)));
    s.dispatch(removeObjects(id, [list[0].id]));
    expect(objectsOf(s)).toHaveLength(1);
    expect(objectsOf(s)[0]).not.toHaveProperty('group');
    expect(s.getState().selection).toEqual([]);
  });

  it('叠放顺序：上移/下移一层、置顶/置底，多个一起移动保持相对顺序', () => {
    const s = fresh();
    const [a, b, c, d] = withObjects(s, createShape('rect'), createShape('rect'), createShape('rect'), createShape('rect'));
    const id = slideOf(s).id;
    const order = () => objectsOf(s).map((o) => o.id);
    s.dispatch(reorderObjects(id, [a.id], 'forward'));
    expect(order()).toEqual([b.id, a.id, c.id, d.id]);
    s.dispatch(reorderObjects(id, [b.id, a.id], 'front'));
    expect(order()).toEqual([c.id, d.id, b.id, a.id]);
    s.dispatch(reorderObjects(id, [a.id], 'back'));
    expect(order()).toEqual([a.id, c.id, d.id, b.id]);
    const rev = s.getState().revision;
    s.dispatch(reorderObjects(id, [a.id], 'backward'));
    expect(s.getState().revision).toBe(rev); // 已经在最底下
  });

  it('组合：成员排到一起；选中一个等于选中整组；取消组合', () => {
    const s = fresh();
    const [a, b, c] = withObjects(s, createShape('rect'), createShape('rect'), createShape('rect'));
    const id = slideOf(s).id;
    s.dispatch(groupObjects(id, [a.id, c.id]));
    expect(objectsOf(s).map((o) => o.id)).toEqual([b.id, a.id, c.id]);
    s.setSelection([objectRef(a.id)]);
    expect([...s.getState().selection].sort()).toEqual([objectRef(a.id), objectRef(c.id)].sort());
    s.dispatch(ungroupObjects(id, [a.id]));
    expect(objectsOf(s).every((o) => !o.group)).toBe(true);
  });

  it('进入组合：组里的元素可以单独选中；选了组外的东西或取消选择就退出', () => {
    const s = fresh();
    const [a, b, c] = withObjects(s, createShape('rect'), createShape('rect'), createShape('rect'));
    const id = slideOf(s).id;
    s.dispatch(groupObjects(id, [a.id, b.id]));
    const group = objectsOf(s).find((o) => o.id === a.id)!.group!;
    s.setSelection([objectRef(a.id)], group);
    expect(s.getState().selection).toEqual([objectRef(a.id)]);
    expect(s.getState().openGroup).toBe(group);
    // 在组合里改东西不会退出组合
    s.dispatch(updateObject(id, a.id, { x: 1 }));
    expect(s.getState().openGroup).toBe(group);
    s.setSelection([objectRef(a.id), objectRef(c.id)], group);
    expect(s.getState().openGroup).toBeNull();
    expect([...s.getState().selection].sort()).toEqual([a.id, b.id, c.id].map(objectRef).sort());
    s.setSelection([objectRef(b.id)], group);
    s.setSelection([]);
    expect(s.getState().openGroup).toBeNull();
  });

  it('再制：副本在上层、错开、选中副本；组合换成新的组', () => {
    const s = fresh();
    const [a, b] = withObjects(s, createShape('rect'), createShape('rect'));
    const id = slideOf(s).id;
    s.dispatch(groupObjects(id, [a.id, b.id]));
    s.dispatch(duplicateObjects(id, [a.id, b.id]));
    const list = objectsOf(s);
    expect(list).toHaveLength(4);
    expect(list[2].x).toBe(0.25);
    expect(list[2].group).toBeDefined();
    expect(list[2].group).not.toBe(list[0].group);
    expect(s.getState().selection).toEqual([objectRef(list[2].id), objectRef(list[3].id)]);
  });

  it('自由元素的入场动画存在元素自己身上，恢复缺省就去掉', () => {
    const s = fresh();
    const [o] = withObjects(s, createIcon('rocket'));
    const id = slideOf(s).id;
    s.dispatch(setItemMotion(id, objectRef(o.id), { preset: 'pop' }));
    expect(objectsOf(s)[0].motion).toEqual({ preset: 'pop' });
    s.dispatch(setItemMotion(id, objectRef(o.id), null));
    expect(objectsOf(s)[0]).not.toHaveProperty('motion');
  });

  it('换页面类型、换版式、复制页面时自由元素保留', () => {
    const s = fresh();
    withObjects(s, createText('title'));
    const id = slideOf(s).id;
    s.dispatch(changeSlideEffect(id, 'quote'));
    expect(objectsOf(s)).toHaveLength(1);
    s.dispatch(duplicateSlide(id));
    expect(s.getState().doc.slides[1].objects).toEqual(objectsOf(s));
  });

  it('列表里自由元素在上层、排在效果元素前面', () => {
    const s = fresh();
    const [a, b] = withObjects(s, createShape('rect'), createText('body'));
    const items = slideItems(slideOf(s));
    expect(items.slice(0, 2).map((i) => i.ref)).toEqual([objectRef(b.id), objectRef(a.id)]);
    expect(items[2].kind).toBe('element');
  });

  it('整体替换（组合缩放的结果）和 expandGroups', () => {
    const s = fresh();
    const [a, b] = withObjects(s, createShape('rect'), createShape('rect'));
    const id = slideOf(s).id;
    s.dispatch(groupObjects(id, [a.id, b.id]));
    expect(expandGroups(slideOf(s), [objectRef(b.id)])).toHaveLength(2);
    s.dispatch(replaceObjects(id, objectsOf(s).map((o) => scaleObject(o, 2, [0, 0]))));
    expect(objectsOf(s)[0].w).toBe(6);
  });
});

describe('自由元素：复制和缩放', () => {
  it('cloneObjects 换新 id、平移、组合映射到新组', () => {
    const src = [{ ...createShape('rect'), group: 'g1' }, { ...createShape('rect'), group: 'g1' }];
    const copy = cloneObjects(src, [1, -1]);
    expect(copy.map((o) => o.id)).not.toEqual(src.map((o) => o.id));
    expect(copy[0].group).toBe(copy[1].group);
    expect(copy[0].group).not.toBe('g1');
    expect(copy[0].x).toBe(1);
    expect(copy[0].y).toBe(-1);
  });

  it('scaleObject 同时缩放位置、大小、字号、线宽、圆角和投影', () => {
    const shape: ShapeObject = { ...createShape('round-rect'), x: 1, y: 1, stroke: { color: 'accent', width: 0.05 }, shadow: { color: '#000000', opacity: 0.3, blur: 0.2, dx: 0, dy: 0.1 }, text: richFromPlain('字'), textStyle: { size: 0.3 } };
    const big = scaleObject(shape, 2, [0, 0]) as ShapeObject;
    expect([big.x, big.y, big.w, big.h]).toEqual([2, 2, 6, 3.2]);
    expect(big.radius).toBeCloseTo(shape.radius! * 2, 3);
    expect(big.stroke!.width).toBe(0.1);
    expect(big.shadow!.blur).toBe(0.4);
    expect(big.textStyle!.size).toBe(0.6);
    const text = scaleObject(createText('title'), 0.5, [0, 0]) as TextObject;
    expect(text.style.size).toBe(0.31);
  });
});

describe('形状和图标目录', () => {
  it('每种形状都能生成路径，数字不带浮点噪声', () => {
    for (const s of SHAPES) {
      const d = shapePath(s.id, 120, 80);
      expect(d).toMatch(/^M/);
      expect(d).not.toMatch(/\d\.\d{4,}/);
    }
  });

  it('图标库：id 唯一、分类都存在、每个图标都有路径；搜索按名字和分类', () => {
    expect(new Set(ICONS.map((i) => i.id)).size).toBe(ICONS.length);
    const groups = new Set(ICON_GROUPS.map((g) => g.id));
    for (const i of ICONS) {
      expect(groups.has(i.category)).toBe(true);
      expect(i.paths.length).toBeGreaterThan(0);
    }
    expect(findIcon('rocket')?.label).toBe('火箭');
    expect(searchIcons('火箭').map((i) => i.id)).toContain('rocket');
    expect(searchIcons('科技').length).toBeGreaterThan(20);
    expect(searchIcons('').length).toBe(ICONS.length);
  });
});
