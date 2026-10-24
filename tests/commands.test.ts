import { describe, expect, it } from 'vitest';
import { EditorStore } from '../src/core/store/EditorStore';
import { samplePresentation } from '../src/core/io/samples';
import {
  changeSlideEffect, duplicateSlide, insertSlide, moveSlide, removeSlide, setSlideProp, setTitle,
} from '../src/core/commands';

const fresh = () => new EditorStore(samplePresentation());
/** 示例演示的页数（示例内容会调整，测试不写死） */
const N = samplePresentation().slides.length;

describe('页面命令', () => {
  it('添加页面插在当前页之后并选中', () => {
    const s = fresh();
    const first = s.getState().doc.slides[0].id;
    s.dispatch(insertSlide('number', first));
    const { doc, selectedId } = s.getState();
    expect(doc.slides).toHaveLength(N + 1);
    expect(doc.slides[1].effect).toBe('number');
    expect(selectedId).toBe(doc.slides[1].id);
  });

  it('删除页面后选中相邻页，且至少保留一页', () => {
    const s = fresh();
    const ids = s.getState().doc.slides.map((x) => x.id);
    s.dispatch(removeSlide(ids[2]));
    expect(s.getState().selectedId).toBe(ids[3]);
    for (const id of ids) s.dispatch(removeSlide(id));
    expect(s.getState().doc.slides).toHaveLength(1);
  });

  it('移动、复制', () => {
    const s = fresh();
    const ids = s.getState().doc.slides.map((x) => x.id);
    s.dispatch(moveSlide(ids[0], N - 1));
    expect(s.getState().doc.slides.at(-1)!.id).toBe(ids[0]);
    s.dispatch(duplicateSlide(ids[1]));
    const doc = s.getState().doc;
    expect(doc.slides).toHaveLength(N + 1);
    expect(doc.slides[1].props).toEqual(doc.slides[0].props);
    expect(doc.slides[1].id).not.toBe(doc.slides[0].id);
  });

  it('换效果保留同名字段（标题）', () => {
    const s = fresh();
    const id = s.getState().doc.slides[0].id;
    s.dispatch(setSlideProp(id, 'title', '我的标题'));
    s.dispatch(changeSlideEffect(id, 'reveal'));
    const slide = s.getState().doc.slides[0];
    expect(slide.effect).toBe('reveal');
    expect(slide.props.title).toBe('我的标题');
    expect(slide.props.image).toBe('');
  });

  it('没有变化的命令不进历史', () => {
    const s = fresh();
    s.dispatch(setTitle(s.getState().doc.title));
    expect(s.getState().canUndo).toBe(false);
  });
});

describe('撤销 / 重做', () => {
  it('撤销恢复文档和选择，重做再回来', () => {
    const s = fresh();
    const before = s.getState().doc;
    const id = before.slides[3].id;
    s.select(id);
    s.dispatch(removeSlide(id));
    expect(s.getState().doc.slides).toHaveLength(N - 1);
    s.undo();
    expect(s.getState().doc).toBe(before);
    expect(s.getState().selectedId).toBe(id);
    s.redo();
    expect(s.getState().doc.slides).toHaveLength(N - 1);
  });

  it('连续输入同一个字段合并成一步，失焦后分开', () => {
    const s = fresh();
    const id = s.getState().doc.slides[0].id;
    const original = s.getState().doc.slides[0].props.title;
    s.dispatch(setSlideProp(id, 'title', 'a'));
    s.dispatch(setSlideProp(id, 'title', 'ab'));
    s.dispatch(setSlideProp(id, 'title', 'abc'));
    s.sealHistory();
    s.dispatch(setSlideProp(id, 'title', 'abcd'));
    s.undo();
    expect(s.getState().doc.slides[0].props.title).toBe('abc');
    s.undo();
    expect(s.getState().doc.slides[0].props.title).toBe(original);
    expect(s.getState().canUndo).toBe(false);
  });

  it('新修改会清空重做', () => {
    const s = fresh();
    s.dispatch(setTitle('A'));
    s.undo();
    expect(s.getState().canRedo).toBe(true);
    s.dispatch(setTitle('B'));
    expect(s.getState().canRedo).toBe(false);
  });
});
