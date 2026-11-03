import { describe, expect, it } from 'vitest';
import { EditorStore } from '../src/core/store/EditorStore';
import { blankPresentation, samplePresentation } from '../src/core/io/samples';
import { SHORTCUTS, SHORTCUT_GROUPS, matchShortcut } from '../src/app/shortcuts/keymap';
import { keyCaps, shortcutSheet } from '../src/app/shortcuts/keyLabels';

/** v1.12：快捷键一览（从快捷键表生成）、"?"打开一览、新建空白演示 */

const key = (k: string, mods: { shift?: boolean } = {}) =>
  ({ key: k, ctrlKey: false, metaKey: false, shiftKey: !!mods.shift, altKey: false }) as KeyboardEvent;

describe('快捷键一览', () => {
  it('每条快捷键都属于一览里的某一组', () => {
    for (const s of SHORTCUTS) expect(SHORTCUT_GROUPS).toContain(s.group);
  });

  it('按键写成给人看的样子：Windows 写 Ctrl，Mac 写 ⌘ ⇧ ⌥', () => {
    expect(keyCaps('mod+shift+z')).toEqual(['Ctrl', 'Shift', 'Z']);
    expect(keyCaps('mod+shift+z', true)).toEqual(['⌘', '⇧', 'Z']);
    expect(keyCaps('alt+arrowup')).toEqual(['Alt', '↑']);
    expect(keyCaps('f5')).toEqual(['F5']);
    expect(keyCaps('escape')).toEqual(['Esc']);
  });

  it('同一功能只列一行；四个方向键合成"方向键"；剪贴板快捷键也列在"常用"里', () => {
    const sheet = shortcutSheet();
    expect(sheet.map((g) => g.group)).toEqual([...SHORTCUT_GROUPS]);
    const rows = sheet.flatMap((g) => g.rows);
    const row = (label: string) => rows.find((r) => r.label === label);
    expect(row('微调位置')?.combos).toEqual([['方向键']]);
    expect(row('微调位置（大步）')?.combos).toEqual([['Shift', '方向键']]);
    // 只取第一种写法：按住 Shift 时 ] 变成 } 的那种不重复列
    expect(row('置于顶层')?.combos).toEqual([['Ctrl', 'Shift', ']']]);
    expect(row('重做')?.combos).toEqual([['Ctrl', 'Shift', 'Z']]);
    const common = sheet.find((g) => g.group === '常用')!.rows.map((r) => r.label);
    expect(common.slice(0, 3)).toEqual(['复制', '剪切', '粘贴']);
    for (const g of sheet) expect(new Set(g.rows.map((r) => r.label)).size).toBe(g.rows.length);
  });

  it('"放映"一组里也列出放映中的按键（v1.13）', () => {
    const show = shortcutSheet().find((g) => g.group === '放映')!.rows;
    expect(show.find((r) => r.label === '放映中：激光笔')?.combos).toEqual([['L']]);
    expect(show.find((r) => r.label === '放映中：跳到第几页')?.combos).toEqual([['0-9', 'Enter']]);
  });

  it('按 ? 打开一览（有没有按住 Shift 都认），在输入框里打问号不触发', () => {
    const s = new EditorStore(samplePresentation());
    const sc = matchShortcut(key('?'), s);
    expect(sc?.label).toBe('快捷键一览');
    expect(sc?.inInputs).toBeFalsy();
    expect(matchShortcut(key('?', { shift: true }), s)?.label).toBe('快捷键一览');
  });
});

describe('新建空白演示', () => {
  it('一页标题页，标题是占位文字；每次新建都是新的 id', () => {
    const a = blankPresentation();
    const b = blankPresentation();
    expect(a.slides).toHaveLength(1);
    expect(a.slides[0].effect).toBe('title');
    expect(a.slides[0].props.title).toBe('演示标题');
    expect(a.title).toBe('未命名演示');
    expect(a.id).not.toBe(b.id);
    expect(a.slides[0].id).not.toBe(b.slides[0].id);
  });
});
