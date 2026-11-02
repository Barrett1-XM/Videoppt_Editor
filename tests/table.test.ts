import { describe, expect, it } from 'vitest';
import type { TableObject } from '../src/core/model/types';
import { patchObject } from '../src/core/commands';
import {
  TABLE_MAX_COLS, TABLE_MAX_ROWS, TABLE_ROW_MIN, cellAt, cellRange, cellRole, cellTextStyle, cellsIn, clampRange, clearCells, createTable,
  fillCells, insertCols, insertRows, isBandedRow, normalizeObject, objectLabel, parseGrid, pasteGrid, readableOn, removeCols, removeRows,
  resizeColumn, scaleObject, setCellText, setRowHeight, tableFromGrid, tableGrid, tablePadding, tablePaint, tableToText, tint, withOpacity,
} from '../src/core/objects';
import { plainText, richFromPlain } from '../src/core/richtext';

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const texts = (t: TableObject) => t.cells.map((row) => row.map((c) => plainText(c.text)));

/** 一个 3×3、填好字的表格 */
function sample(): TableObject {
  return tableFromGrid([['项目', 'Q1', 'Q2'], ['收入', '120', '180'], ['成本', '80', '95']]);
}

describe('表格：数据规则', () => {
  it('新建的表格是合法的，规范化不改变它', () => {
    const t = createTable(3, 4);
    expect(t.cells).toHaveLength(3);
    expect(t.cells[0]).toHaveLength(4);
    expect(sum(t.cols)).toBeCloseTo(1, 6);
    expect(normalizeObject(t)).toEqual(t);
    expect(objectLabel(t)).toBe('表格 3×4');
  });

  it('行列数有上限，至少一行一列', () => {
    const big = createTable(99, 99);
    expect(big.cells).toHaveLength(TABLE_MAX_ROWS);
    expect(big.cols).toHaveLength(TABLE_MAX_COLS);
    const tiny = createTable(0, 0);
    expect(tiny.cells).toHaveLength(1);
    expect(tiny.cols).toHaveLength(1);
  });

  it('规范化修好残缺的数据：短的行补空格子，列宽比例重新归一，行高补齐、夹紧', () => {
    const raw = { kind: 'table', id: 't', x: 0, y: 0, w: 6, cols: [1, 1], rows: [0.001], cells: [[{ text: 'a' }, { text: 'b' }, { text: 'c' }], [{ text: 'd' }]] };
    const t = normalizeObject(raw) as TableObject;
    expect(texts(t)).toEqual([['a', 'b', 'c'], ['d', '', '']]);
    expect(t.cols).toHaveLength(3);
    expect(sum(t.cols)).toBeCloseTo(1, 6);
    expect(t.rows).toHaveLength(2);
    expect(t.rows[0]).toBe(TABLE_ROW_MIN);
    expect(normalizeObject({ ...raw, cells: [] })).toBeUndefined();
  });

  it('样式选项只存和缺省不同的', () => {
    const t = normalizeObject({ ...createTable(2, 2), design: { preset: 'band', header: true, banded: false, color: 'accent', bogus: 1 } }) as TableObject;
    expect(t.design).toEqual({ banded: false });
    const plain = patchObject(t, { design: { banded: undefined } }) as TableObject;
    expect(plain.design).toBeUndefined();
  });
});

describe('表格：增删行列', () => {
  it('插入行：新行在指定位置，行高跟着相邻的行', () => {
    let t = setRowHeight(sample(), 1, 0.9);
    t = insertRows(t, 1, 2);
    expect(texts(t).map((r) => r[0])).toEqual(['项目', '', '', '收入', '成本']);
    expect(t.rows[1]).toBe(0.9);
    const full = createTable(TABLE_MAX_ROWS, 2);
    expect(insertRows(full, 0)).toBe(full);
  });

  it('插入列时表格总宽不变，各列按比例让出位置', () => {
    const t = insertCols(sample(), 3);
    expect(t.cols).toHaveLength(4);
    expect(sum(t.cols)).toBeCloseTo(1, 6);
    expect(t.cols[3]).toBeCloseTo(0.25, 3);
    expect(t.cells.every((row) => row.length === 4)).toBe(true);
  });

  it('删除行列至少留一行一列', () => {
    const t = sample();
    expect(texts(removeRows(t, 1))).toEqual([['项目', 'Q1', 'Q2'], ['成本', '80', '95']]);
    expect(removeRows(t, 0, 2)).toBe(t);
    const c = removeCols(t, 0, 1);
    expect(texts(c)).toEqual([['Q2'], ['180'], ['95']]);
    expect(c.cols).toEqual([1]);
    expect(removeCols(c, 0)).toBe(c);
  });

  it('改列宽：两列此消彼长，不能窄过下限', () => {
    const t = sample();
    const wider = resizeColumn(t, 1, 1);
    expect(sum(wider.cols)).toBeCloseTo(1, 6);
    expect(wider.cols[0] * t.w).toBeCloseTo(t.cols[0] * t.w + 1, 2);
    expect(wider.cols[2]).toBe(t.cols[2]);
    const squeezed = resizeColumn(t, 1, 100);
    expect(squeezed.cols[1] * t.w).toBeGreaterThanOrEqual(0.199);
    expect(resizeColumn(t, 0, 1)).toBe(t);
  });
});

describe('表格：内容', () => {
  it('从 Excel 复制的数据：按 Tab 和换行拆开，铺进表格，不够的行列自动加', () => {
    expect(parseGrid('a\tb\r\nc\td\n')).toEqual([['a', 'b'], ['c', 'd']]);
    const t = pasteGrid(createTable(2, 2), 1, 1, [['x', 'y'], ['z', 'w']]);
    expect(texts(t)).toEqual([['', '', ''], ['', 'x', 'y'], ['', 'z', 'w']]);
  });

  it('复制格子得到 Tab 分隔的文字，能还原成同样的表格', () => {
    const t = sample();
    expect(tableToText(t, cellRange([1, 1], [2, 2]))).toBe('120\t180\n80\t95');
    expect(texts(tableFromGrid(parseGrid(tableToText(t))))).toEqual(texts(t));
  });

  it('粘贴覆盖格子时保留原来的格式', () => {
    let t = setCellText(sample(), 1, 1, richFromPlain('120', { bold: true, color: '#ff0000' }));
    t = pasteGrid(t, 1, 1, [['999']]);
    expect(t.cells[1][1].text).toEqual([{ runs: [{ text: '999', bold: true, color: '#ff0000' }] }]);
  });

  it('清空格子保留格式和段落设置，底色可以单独设、可以恢复', () => {
    let t = setCellText(sample(), 0, 0, [{ runs: [{ text: '项目', italic: true }], align: 'center' }]);
    t = clearCells(t, cellRange([0, 0]));
    expect(t.cells[0][0].text).toEqual([{ runs: [{ text: '', italic: true }], align: 'center' }]);
    t = fillCells(t, cellRange([1, 0], [2, 0]), '#ffeeaa');
    expect(t.cells.map((r) => r[0].fill)).toEqual([undefined, '#ffeeaa', '#ffeeaa']);
    expect(fillCells(t, cellRange([1, 0], [2, 0]), undefined).cells[1][0]).not.toHaveProperty('fill');
  });

  it('范围：两个角哪个在前都行，越界的夹回表格里', () => {
    expect(cellRange([2, 0], [0, 2])).toEqual({ r0: 0, c0: 0, r1: 2, c1: 2 });
    expect(cellsIn(cellRange([0, 1], [1, 2]))).toEqual([[0, 1], [0, 2], [1, 1], [1, 2]]);
    expect(clampRange(sample(), { r0: 1, c0: 1, r1: 9, c1: 9 })).toEqual({ r0: 1, c0: 1, r1: 2, c1: 2 });
  });
});

describe('表格：排版和样式', () => {
  it('行高取最小行高和"文字 + 上下留白"里大的；点在哪一格按网格算', () => {
    const t = sample();
    const pad = tablePadding(t);
    const grid = tableGrid(t, [[0.2, 0.2, 0.2], [1, 0.2, 0.2], [0.2, 0.2, 0.2]]);
    expect(grid.xs[grid.xs.length - 1]).toBe(t.w);
    expect(grid.ys[1]).toBeCloseTo(t.rows[0], 6);
    expect(grid.ys[2] - grid.ys[1]).toBeCloseTo(1 + pad.y * 2, 6);
    expect(cellAt(grid, t.w - 0.01, grid.ys[2] + 0.01)).toEqual([2, 2]);
    expect(cellAt(grid, -5, 99)).toEqual([2, 0]);
  });

  it('表头、第一列、汇总行加粗；隔行底色从表头下面数起', () => {
    const t: TableObject = { ...sample(), design: { firstCol: true, total: true } };
    expect(cellRole(t, 0, 0)).toEqual({ header: true, firstCol: false, total: false });
    expect(cellRole(t, 1, 0).firstCol).toBe(true);
    expect(cellRole(t, 2, 1).total).toBe(true);
    expect(cellTextStyle(t, 0, 1).weight).toBe(700);
    expect(cellTextStyle(t, 1, 1).weight).toBeUndefined();
    expect([0, 1, 2].map((r) => isBandedRow(t, r))).toEqual([false, false, true]);
  });

  it('表头文字颜色跟底色对比：浅色底用深色字，深色底用白字', () => {
    expect(readableOn('#ffd400')).toBe('#14161c');
    expect(readableOn('#1677ff')).toBe('#ffffff');
    expect(withOpacity('#ff0000', 0.5)).toBe('rgba(255,0,0,0.5)');
    expect(withOpacity('rgba(0,0,0,0.5)', 0.5)).toBe('rgba(0,0,0,0.25)');
    const paint = tablePaint(sample(), (c) => (c === 'accent' ? '#ffd400' : c === 'background' ? '#ffffff' : '#333333'));
    expect(paint.headerText).toBe('#14161c');
    expect(cellTextStyle(sample(), 0, 0, paint).color).toBe('#14161c');
  });

  it('淡底按线性混合换算透明度：深色背景上的浅色淡底不会发亮', () => {
    const onDark = Number(tint('#ffffff', 0.08, '#000000').match(/,([\d.]+)\)$/)![1]);
    expect(onDark).toBeLessThan(0.02);
    const onLight = Number(tint('#000000', 0.08, '#ffffff').match(/,([\d.]+)\)$/)![1]);
    expect(onLight).toBeGreaterThan(0.08);
    expect(tint('accent', 0.5, '#000000')).toBe('accent');
  });

  it('整体缩放：宽度、行高、字号（包括单独设了字号的字）一起变', () => {
    const t = setCellText(sample(), 1, 1, richFromPlain('120', { size: 0.3 }));
    const s = scaleObject(t, 2, [0, 0]) as TableObject;
    expect(s.w).toBeCloseTo(t.w * 2, 3);
    expect(s.rows[0]).toBeCloseTo(t.rows[0] * 2, 3);
    expect(s.textStyle?.size).toBeCloseTo(0.36, 3);
    expect(s.cells[1][1].text[0].runs[0].size).toBeCloseTo(0.6, 3);
  });
});
