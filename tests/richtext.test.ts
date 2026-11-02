import { describe, expect, it } from 'vitest';
import type { RichText } from '../src/core/model/types';
import {
  commonFormat, deleteRange, formatAll, formatAt, formatParagraphs, formatRange, listMarkers, locate, normalizeRich, plainText,
  replaceRange, richFromPlain, splitParagraph, textLength,
} from '../src/core/richtext';
import { isFontChoice } from '../src/core/objects';
import { migrate } from '../src/core/model/migrate';

const norm = (raw: unknown) => normalizeRich(raw, isFontChoice);
const rich = (...paras: (string | RichText[number])[]): RichText =>
  paras.map((p) => (typeof p === 'string' ? { runs: p ? [{ text: p }] : [] } : p));

describe('富文本：数据规则', () => {
  it('纯文字和富文本互转：每行一段', () => {
    const rt = richFromPlain('第一行\n\n第三行');
    expect(rt).toHaveLength(3);
    expect(rt[1].runs).toEqual([]);
    expect(plainText(rt)).toBe('第一行\n\n第三行');
    expect(textLength(rt)).toBe(8);
  });

  it('规范化：旧的纯文字升级、相邻同格式合并、空截去掉、非法格式丢掉、换行变空格', () => {
    expect(norm('a\nb')).toEqual(rich('a', 'b'));
    expect(norm([{ runs: [{ text: 'ab', bold: true }, { text: 'c', bold: true }, { text: '' }, { text: 'd', color: 'not-a-color', size: 99 }] }]))
      .toEqual([{ runs: [{ text: 'abc', bold: true }, { text: 'd', size: 4 }] }]);
    expect(norm([{ runs: [{ text: 'x\ny' }], list: 'star', level: 9, align: 'center' }])).toEqual([{ runs: [{ text: 'x y' }], level: 4, align: 'center' }]);
    expect(norm(null)).toEqual([{ runs: [] }]);
  });

  it('空段落留一截空文字记住格式', () => {
    expect(norm([{ runs: [{ text: '', bold: true }] }])).toEqual([{ runs: [{ text: '', bold: true }] }]);
  });

  it('整体改格式：去掉每截文字的同类格式', () => {
    const rt: RichText = [{ runs: [{ text: 'a', color: '#ff0000' }, { text: 'b', bold: true }] }];
    expect(formatAll(rt, { color: undefined })).toEqual([{ runs: [{ text: 'a' }, { text: 'b', bold: true }] }]);
  });

  it('版本迁移：文本框、形状里的纯文字变成富文本', () => {
    const doc = migrate({
      schemaVersion: 6, id: 'd', title: 't', theme: { accent: '#3d8bff' },
      slides: [{ id: 's', effect: 'blank', duration: 5, props: {}, objects: [{ id: 'o', kind: 'text', x: 0, y: 0, w: 2, text: '一\n二', style: { size: 0.2 } }] }],
    });
    expect(doc.schemaVersion).toBe(7);
    expect((doc.slides[0].objects![0] as { text: RichText }).text).toEqual(rich('一', '二'));
  });
});

describe('富文本：按位置编辑', () => {
  const two = (): RichText => [{ runs: [{ text: 'ab' }, { text: 'cd', bold: true }] }, { runs: [{ text: 'ef' }], list: 'bullet' }];

  it('位置：段落之间算一个字', () => {
    expect(locate(two(), 4)).toEqual({ p: 0, at: 4 });
    expect(locate(two(), 5)).toEqual({ p: 1, at: 0 });
    expect(locate(two(), 99)).toEqual({ p: 1, at: 2 });
  });

  it('打字跟前面那个字的格式；换行分段，新段沿用项目符号', () => {
    expect(formatAt(two(), 3)).toEqual({ bold: true });
    expect(formatAt(two(), 0)).toEqual({});
    const rt = replaceRange(two(), 6, 6, 'X\nY');
    expect(plainText(rt)).toBe('abcd\neX\nYf');
    expect(rt[2].list).toBe('bullet');
    expect(replaceRange(two(), 4, 4, '!')[0].runs).toEqual([{ text: 'ab' }, { text: 'cd!', bold: true }]);
  });

  it('删除：跨段时后一段接到前一段，段落设置用前一段的', () => {
    const rt = deleteRange(two(), 3, 6);
    expect(plainText(rt)).toBe('abcf');
    expect(rt).toHaveLength(1);
    expect(rt[0].list).toBeUndefined();
  });

  it('删光一段的字，记住开头的格式', () => {
    const rt = deleteRange([{ runs: [{ text: 'cd', bold: true }] }], 0, 2);
    expect(rt).toEqual([{ runs: [{ text: '', bold: true }] }]);
    expect(formatAt(rt, 0)).toEqual({ bold: true });
  });

  it('回车：新段接着用光标处的格式', () => {
    const rt = splitParagraph(two(), 4);
    expect(rt).toHaveLength(3);
    expect(rt[1]).toEqual({ runs: [{ text: '', bold: true }] });
  });

  it('选中一段改格式，相邻同格式合并；共同格式', () => {
    const rt = formatRange(two(), 1, 3, { bold: true });
    expect(rt[0].runs).toEqual([{ text: 'a' }, { text: 'bcd', bold: true }]);
    expect(commonFormat(rt, 1, 4)).toEqual({ bold: true });
    expect(commonFormat(rt, 0, 4)).toEqual({ bold: 'mixed' });
    expect(formatRange(rt, 0, 4, { bold: undefined })[0].runs).toEqual([{ text: 'abcd' }]);
  });

  it('改段落：选区经过的每一段', () => {
    const rt = formatParagraphs(two(), 2, 6, () => ({ list: 'number' }));
    expect(rt.map((p) => p.list)).toEqual(['number', 'number']);
  });
});

describe('项目符号和编号', () => {
  it('同一级连续编号，中间的更深一级不打断，普通段落重新开始', () => {
    const rt: RichText = [
      { runs: [], list: 'number' },
      { runs: [], list: 'number', level: 1 },
      { runs: [], list: 'number', level: 1 },
      { runs: [], list: 'number' },
      { runs: [] },
      { runs: [], list: 'number' },
      { runs: [], list: 'bullet', level: 1 },
    ];
    expect(listMarkers(rt)).toEqual(['1.', 'a.', 'b.', '2.', null, '1.', '◦']);
  });
});
