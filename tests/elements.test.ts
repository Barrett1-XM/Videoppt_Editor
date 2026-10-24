import { describe, expect, it } from 'vitest';
import { EditorStore } from '../src/core/store/EditorStore';
import { samplePresentation } from '../src/core/io/samples';
import { SCHEMA_VERSION } from '../src/core/model/types';
import { parseProject, serializeProject } from '../src/core/io/projectFile';
import {
  changeSlideEffect, duplicateSlide, resetElementLayout, resetSlideLayout, setElementHidden, setElementLayout,
} from '../src/core/commands';

const fresh = () => new EditorStore(samplePresentation());
const first = (s: EditorStore) => s.getState().doc.slides[0];

describe('元素布局命令', () => {
  it('一次拖动（连续很多次修改）只算一步撤销', () => {
    const s = fresh();
    const id = first(s).id;
    for (let i = 1; i <= 20; i++) s.dispatch(setElementLayout(id, 'title', { dx: i * 0.1 }));
    s.sealHistory();
    expect(first(s).elements).toEqual({ title: { dx: 2 } });
    s.undo();
    expect(first(s).elements).toBeUndefined();
    expect(s.getState().canUndo).toBe(false);
  });

  it('调回默认值时字段被清掉，文档里不留空对象', () => {
    const s = fresh();
    const id = first(s).id;
    s.dispatch(setElementLayout(id, 'title', { dx: 1 }));
    s.dispatch(setElementLayout(id, 'title', { dx: 0 }));
    expect('elements' in first(s)).toBe(false);
  });

  it('没有变化的修改不进历史', () => {
    const s = fresh();
    s.dispatch(setElementLayout(first(s).id, 'title', { dx: 0, scale: 1 }));
    expect(s.getState().canUndo).toBe(false);
  });

  it('隐藏、恢复单个元素、恢复整页', () => {
    const s = fresh();
    const id = first(s).id;
    s.dispatch(setElementHidden(id, 'subtitle', true));
    s.dispatch(setElementLayout(id, 'title', { scale: 1.5 }));
    expect(first(s).elements).toEqual({ subtitle: { hidden: true }, title: { scale: 1.5 } });
    s.dispatch(resetElementLayout(id, 'subtitle'));
    expect(first(s).elements).toEqual({ title: { scale: 1.5 } });
    s.dispatch(resetSlideLayout(id));
    expect(first(s).elements).toBeUndefined();
  });

  it('换效果时丢掉布局，复制页面时布局独立复制', () => {
    const s = fresh();
    const id = first(s).id;
    s.dispatch(setElementLayout(id, 'title', { dx: 1 }));
    s.dispatch(duplicateSlide(id));
    const [a, b] = s.getState().doc.slides;
    expect(b.elements).toEqual(a.elements);
    expect(b.elements).not.toBe(a.elements);
    s.dispatch(changeSlideEffect(id, 'reveal'));
    expect(first(s).elements).toBeUndefined();
  });
});

describe('元素选择', () => {
  it('切换页面时清空元素选择', () => {
    const s = fresh();
    s.setSelection(['title']);
    expect(s.getState().selection).toEqual(['title']);
    s.select(s.getState().doc.slides[1].id);
    expect(s.getState().selection).toEqual([]);
  });

  it('元素不存在了（换成没有这个元素的效果）就自动取消选择', () => {
    const s = fresh();
    const id = first(s).id;
    s.setSelection(['divider', 'title']);
    s.dispatch(changeSlideEffect(id, 'section')); // 章节页也有标题，但没有装饰线
    expect(s.getState().selection).toEqual(['title']);
    s.setSelection(['不存在的元素']);
    expect(s.getState().selection).toEqual([]);
  });

  it('列表展开的元素（card1、card2……）也能选中', () => {
    const s = fresh();
    s.dispatch(changeSlideEffect(first(s).id, 'bullets'));
    s.setSelection(['card2']);
    expect(s.getState().selection).toEqual(['card2']);
  });
});

describe('布局与工程文件', () => {
  it('布局随工程文件保存和读回', () => {
    const s = fresh();
    s.dispatch(setElementLayout(first(s).id, 'title', { dx: -1.5, dy: 0.4, scale: 0.8 }));
    const doc = s.getState().doc;
    expect(parseProject(serializeProject(doc))).toEqual(doc);
  });

  it('读入时修复坏的布局数据', () => {
    const doc = samplePresentation();
    const bad = { ...doc, slides: [{ ...doc.slides[0], elements: { title: { dx: 'x', scale: 0 }, ghost: { dx: 1 } } }, ...doc.slides.slice(1)] };
    const fixed = parseProject(JSON.stringify(bad));
    expect(fixed.slides[0].elements).toEqual({ title: { scale: 0.2 } });
  });

  it('能打开 v2 版本（布局层之前）保存的文件', () => {
    const v2 = { ...samplePresentation(), schemaVersion: 2 };
    const doc = parseProject(JSON.stringify(v2));
    expect(doc.schemaVersion).toBe(SCHEMA_VERSION);
    expect(doc.slides.every((x) => x.elements === undefined)).toBe(true);
  });
});
