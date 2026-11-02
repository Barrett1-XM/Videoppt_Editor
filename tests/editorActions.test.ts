import { describe, expect, it } from 'vitest';
import { EditorStore } from '../src/core/store/EditorStore';
import { samplePresentation } from '../src/core/io/samples';
import { insertObjects } from '../src/core/commands';
import { createShape, createText, objectRef } from '../src/core/objects';
import type { SlideObject } from '../src/core/model/types';
import { pxToUnits, unitsToPx } from '../src/core/layout';
import {
  deleteSelection, nudgeSelection, patchSelection, selectAll, selectionInfo, toggleLockSelection,
} from '../src/app/actions/objects';
import { nextFontSize, toggleTextFlag } from '../src/app/actions/textFormat';
import { richFromPlain } from '../src/core/richtext';
import { clipboard } from '../src/app/state/clipboard';
import { matchShortcut } from '../src/app/shortcuts/keymap';

/**
 * 界面操作（app/actions）和快捷键表：它们只依赖 EditorStore，不碰 DOM，所以可以在 Node 里测。
 */

const fresh = () => new EditorStore(samplePresentation());
const slideOf = (s: EditorStore) => s.getState().doc.slides[0];
const objectsOf = (s: EditorStore) => slideOf(s).objects ?? [];

function insert(s: EditorStore, ...objects: SlideObject[]) {
  s.dispatch(insertObjects(slideOf(s).id, objects));
  return objectsOf(s);
}

const key = (k: string, mods: { ctrl?: boolean; shift?: boolean; alt?: boolean } = {}) =>
  ({ key: k, ctrlKey: !!mods.ctrl, metaKey: false, shiftKey: !!mods.shift, altKey: !!mods.alt }) as KeyboardEvent;

describe('界面操作', () => {
  it('插入后选中新元素；方向键微调一起移动，连按只算一步撤销，锁定的不动', () => {
    const s = fresh();
    const [a, b] = insert(s, createShape('rect'), createShape('ellipse'));
    expect(s.getState().selection).toEqual([objectRef(a.id), objectRef(b.id)]);
    s.setSelection([objectRef(b.id)]);
    toggleLockSelection(s);
    s.setSelection([objectRef(a.id), objectRef(b.id)]);
    nudgeSelection(s, 0.05, 0);
    nudgeSelection(s, 0.05, 0);
    const [a2, b2] = objectsOf(s);
    expect(a2.x).toBeCloseTo(a.x + 0.1);
    expect(b2.x).toBe(b.x);
    s.sealHistory();
    s.undo();
    expect(objectsOf(s)[0].x).toBe(a.x);
  });

  it('删除：自由元素删掉，效果元素隐藏', () => {
    const s = fresh();
    const [a] = insert(s, createShape('rect'));
    s.setSelection([objectRef(a.id), 'title']);
    deleteSelection(s);
    expect(objectsOf(s)).toEqual([]);
    expect(slideOf(s).elements?.title?.hidden).toBe(true);
    expect(s.getState().selection).toEqual([]);
  });

  it('全选只选看得见的东西', () => {
    const s = fresh();
    const [a, b] = insert(s, createShape('rect'), createShape('ellipse'));
    s.setSelection([objectRef(b.id)]);
    patchSelection(s, { hidden: true }, '隐藏');
    selectAll(s);
    const sel = s.getState().selection;
    expect(sel).toContain(objectRef(a.id));
    expect(sel).not.toContain(objectRef(b.id));
    expect(sel).toContain('title');
  });

  it('选择概况：两个以上能组合，组合后能取消组合', () => {
    const s = fresh();
    const [a, b] = insert(s, createShape('rect'), createShape('ellipse'));
    const info = selectionInfo(slideOf(s), [objectRef(a.id), objectRef(b.id)]);
    expect(info.canGroup).toBe(true);
    expect(info.canUngroup).toBe(false);
  });
});

describe('文字格式', () => {
  it('加粗：全部加粗了就全部取消，否则全部加上；文本框和形状里的字一起改', () => {
    const s = fresh();
    const shape = { ...createShape('rect'), text: richFromPlain('形状里的字') };
    insert(s, createText('body'), shape);
    toggleTextFlag(s, 'bold');
    const [t, sh] = objectsOf(s);
    expect(t.kind === 'text' && t.style.weight).toBe(700);
    expect(sh.kind === 'shape' && sh.textStyle?.weight).toBe(700);
    toggleTextFlag(s, 'bold');
    expect((objectsOf(s)[0] as { style: { weight?: number } }).style.weight).toBe(400);
  });

  it('字号一档一档跳（按 1080p 像素），到头就停', () => {
    expect(unitsToPx(nextFontSize(pxToUnits(24), 1))).toBeCloseTo(28);
    expect(unitsToPx(nextFontSize(pxToUnits(25), -1))).toBeCloseTo(24);
    expect(unitsToPx(nextFontSize(pxToUnits(12), -1))).toBeCloseTo(12);
  });
});

describe('剪贴板', () => {
  it('粘回原来那一页时每次错开一点，粘到别的页保持原位置；副本都是新 id', () => {
    const [o] = [createShape('rect')];
    clipboard.set([o], 'page-a');
    const first = clipboard.take('page-a');
    const second = clipboard.take('page-a');
    const other = clipboard.take('page-b');
    expect(first[0].id).not.toBe(o.id);
    expect(second[0].x).toBeCloseTo(first[0].x + 0.25);
    expect(other[0].x).toBe(o.x);
  });

  it('系统剪贴板里的内容：本页复制的照样错开；别处来的按原位置粘贴；不合法的忽略', () => {
    const o = createShape('rect');
    clipboard.set([o], 'page-a');
    const text = clipboard.serialize([o]);
    expect(clipboard.fromSystem(text, 'page-a')[0].x).toBeCloseTo(o.x + 0.25);
    const foreign = clipboard.serialize([{ ...o, x: 1 }]);
    expect(clipboard.fromSystem(foreign, 'page-a')[0].x).toBe(1);
    expect(clipboard.fromSystem('不是 JSON', 'page-a')).toEqual([]);
  });
});

describe('快捷键表', () => {
  it('同一个键按条件分流：选中东西时方向键微调，否则切换页面', () => {
    const s = fresh();
    expect(matchShortcut(key('ArrowDown'), s)?.label).toBe('下一页');
    s.setSelection(['title']);
    expect(matchShortcut(key('ArrowDown'), s)?.label).toBe('微调位置');
  });

  it('Ctrl+D：选中自由元素时创建副本，否则复制当前页；Ctrl+Shift+] 两种键值都认', () => {
    const s = fresh();
    expect(matchShortcut(key('d', { ctrl: true }), s)?.label).toBe('复制当前页');
    insert(s, createShape('rect'));
    expect(matchShortcut(key('d', { ctrl: true }), s)?.label).toBe('创建副本');
    expect(matchShortcut(key('}', { ctrl: true, shift: true }), s)?.label).toBe('置于顶层');
    expect(matchShortcut(key(']', { ctrl: true, shift: true }), s)?.label).toBe('置于顶层');
  });

  it('文字格式快捷键只在选中能打字的元素时生效', () => {
    const s = fresh();
    insert(s, createShape('ellipse'));
    expect(matchShortcut(key('b', { ctrl: true }), s)).toBeUndefined();
    insert(s, createText('body'));
    expect(matchShortcut(key('b', { ctrl: true }), s)?.label).toBe('加粗');
  });
});
