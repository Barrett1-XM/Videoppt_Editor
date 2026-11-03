import type { TableCell, TableDesign, TableObject, TextStyle } from '../../../core/model/types';
import { TABLE_MAX_COLS, TABLE_MAX_ROWS } from '../../../core/objects/table';
import { fillColor } from './colors';
import type { ObjectStart, SlideScope } from './context';
import { foldStyle, readText } from './text';
import { child, flag, kids, num, type XNode } from './xml';

/**
 * 表格（a:tbl）→ 表格元素：列宽、行高、每一格的富文本和底色，表头、隔行、第一列、汇总行这些开关。
 * 合并的单元格拆开（内容留在左上角那一格）；PowerPoint 表格样式的配色由我们的表格样式代替。
 */
export function readTable(tbl: XNode | undefined, base: ObjectStart, boxH: number, scope: SlideScope): TableObject | undefined {
  const widths = kids(child(tbl, 'a:tblGrid'), 'a:gridCol').map((c) => num(c, 'w', 0)!);
  const rowsIn = kids(tbl, 'a:tr');
  if (!widths.length || !rowsIn.length) return undefined;
  if (rowsIn.length > TABLE_MAX_ROWS || widths.length > TABLE_MAX_COLS) scope.report.approximate(`超过 ${TABLE_MAX_ROWS} 行或 ${TABLE_MAX_COLS} 列的表格（多出的部分没有导入）`);
  const colCount = Math.min(TABLE_MAX_COLS, widths.length);
  const rowNodes = rowsIn.slice(0, TABLE_MAX_ROWS);

  let merged = false;
  const read = rowNodes.map((tr) => {
    const tcs = kids(tr, 'a:tc');
    return Array.from({ length: colCount }, (_, c) => {
      const tc = tcs[c];
      if (!tc) return undefined;
      if (flag(tc, 'hMerge') || flag(tc, 'vMerge') || num(tc, 'gridSpan', 1)! > 1 || num(tc, 'rowSpan', 1)! > 1) merged = true;
      if (flag(tc, 'hMerge') || flag(tc, 'vMerge')) return undefined;
      const text = readText(child(tc, 'a:txBody'), { lists: [], bodies: [], styleColor: true }, scope);
      const fill = child(tc, 'a:tcPr')?.children.find((n) => n.name === 'a:solidFill');
      return { text, fill: fill ? fillColor(fill, scope.master.theme)?.hex : undefined };
    });
  });
  if (merged) scope.report.approximate('合并的单元格（拆开了）');

  // 表格的文字样式：取正文第一格有字的（表头常常加粗、变色，不适合当整张表的样式）
  const pr = child(tbl, 'a:tblPr');
  const header = flag(pr, 'firstRow');
  const sample = read.slice(header ? 1 : 0).flat().find((c) => c && !c.text.empty) ?? read.flat().find((c) => !!c);
  const style: TextStyle = { ...(sample?.text.style ?? { size: 0.18 }) };
  delete style.valign;
  delete style.align;

  const cells: TableCell[][] = read.map((row) => row.map((c) => {
    if (!c) return { text: [] };
    const cell: TableCell = { text: foldStyle(c.text.text, c.text.style, style) };
    if (c.fill) cell.fill = c.fill;
    return cell;
  }));

  const total = widths.slice(0, colCount).reduce((a, b) => a + b, 0);
  const w = scope.page.len(total);
  const rows = rowNodes.map((tr) => scope.page.len(num(tr, 'h', 370840)!));
  const h = rows.reduce((a, b) => a + b, 0);
  // 框的左上角不变（PowerPoint 的外框大小常常和列宽之和对不上）
  const left = base.x - base.w / 2;
  const top = base.y + boxH / 2;

  const design: TableDesign = {};
  if (!header) design.header = false;
  if (!flag(pr, 'bandRow')) design.banded = false;
  if (flag(pr, 'firstCol')) design.firstCol = true;
  if (flag(pr, 'lastRow')) design.total = true;

  scope.report.tables++;
  const out: TableObject = {
    ...base, x: left + w / 2, y: top - h / 2, w, kind: 'table',
    cols: widths.slice(0, colCount).map((v) => v / total), rows, cells, textStyle: style,
  };
  if (Object.keys(design).length) out.design = design;
  return out;
}
