import type { TableObject } from '../../../core/model/types';
import {
  cellRole, cellTextStyle, isBandedRow, tableGrid, tablePadding, tablePaint, type TablePaint,
} from '../../../core/objects/table';
import { layoutRich, loadRichFonts } from '../../../engine/objects/text';
import type { SlideContext } from './context';
import type { Shape } from './objects';
import { boundsOf, nonVisual } from './objects';
import { anchorOf, textBody } from './text';
import { emu, frame, solidFill, angle } from './xml';

/**
 * 表格 → PowerPoint 的原生表格：每一格的字（富文本）、底色、框线都按画面上的样式写出来，
 * 在 PowerPoint 里可以继续改字、加行列。四种样式的线条规则和 engine/objects/table.ts 一致。
 */

type Side = 'L' | 'R' | 'T' | 'B';
type Border = { color: string; width: number } | null;

/** 每一格四条边的线（null = 没有线） */
function borders(o: TableObject, paint: TablePaint): Border[][][] {
  const rows = o.cells.length, cols = o.cols.length;
  const hasHeader = cellRole(o, 0, 0).header;
  const rule = { color: paint.rule, width: paint.ruleWidth };
  const strong = (width: number) => ({ color: paint.strong, width });
  // 横线 h[r] 是第 r 行上边（第 r - 1 行下边），竖线 v[c] 是第 c 列左边
  const h: Border[] = Array(rows + 1).fill(null);
  const v: Border[] = Array(cols + 1).fill(null);
  switch (paint.preset) {
    case 'grid':
      h.fill(rule);
      v.fill(rule);
      if (hasHeader && rows > 1) h[1] = strong(paint.ruleWidth * 1.6);
      break;
    case 'clean':
      for (let r = 1; r < rows; r++) h[r] = rule;
      h[0] = strong(paint.strongWidth);
      if (hasHeader && rows > 1) h[1] = strong(paint.ruleWidth * 1.6);
      h[rows] = strong(paint.strongWidth);
      break;
    case 'card':
      for (let r = 1; r < rows; r++) if (!(hasHeader && r === 1)) h[r] = rule;
      break;
    default:
      for (let r = 1; r <= rows; r++) if (!(hasHeader && r === 1)) h[r] = rule;
  }
  const total = o.cells.findIndex((_, r) => cellRole(o, r, 0).total);
  if (total > 0) h[total] = strong(paint.ruleWidth * 1.8);
  return o.cells.map((_, r) => o.cols.map((_, c) => [v[c], v[c + 1], h[r], h[r + 1]]));
}

function lineXml(side: Side, b: Border): string {
  const tag = `a:ln${side}`;
  if (!b) return `<${tag} w="0"><a:noFill/></${tag}>`;
  return `<${tag} w="${emu(b.width)}" cap="flat" cmpd="sng" algn="ctr">${solidFill(b.color)}<a:prstDash val="solid"/></${tag}>`;
}

export async function tableXml(o: TableObject, ctx: SlideContext): Promise<Shape> {
  const paint = tablePaint(o, ctx.resolve);
  const pad = tablePadding(o);
  const opacity = o.opacity ?? 1;
  const tctx = { ...ctx, opacity };

  // 行高按画面上的排版算（字多的行自动变高），和画面一致
  const bases = o.cells.map((row, r) => row.map((_, c) => cellTextStyle(o, r, c, paint)));
  await Promise.all(o.cells.flatMap((row, r) => row.map((cell, c) => loadRichFonts(cell.text, bases[r][c], ctx.style))));
  const heights = o.cells.map((row, r) => row.map((cell, c) => layoutRich(cell.text, bases[r][c], Math.max(0.01, o.cols[c] * o.w - pad.x * 2), ctx.style).height));
  const grid = tableGrid(o, heights);
  const H = grid.ys[grid.ys.length - 1];
  const lines = borders(o, paint);

  const cols = o.cols.map((_, c) => `<a:gridCol w="${emu(grid.xs[c + 1] - grid.xs[c])}"/>`).join('');
  const rows = o.cells.map((row, r) => {
    const rowFill = cellRole(o, r, 0).header ? paint.headerFill : isBandedRow(o, r) ? paint.bandFill : paint.cardFill;
    const cells = row.map((cell, c) => {
      const base = bases[r][c];
      const body = textBody(cell.text, base, tctx, { anchor: anchorOf(base.valign) }, 'a:txBody');
      const fill = cell.fill ? ctx.resolve(cell.fill) : rowFill;
      const [l, rt, t, b] = lines[r][c];
      const props = `<a:tcPr marL="${emu(pad.x)}" marR="${emu(pad.x)}" marT="${emu(pad.y)}" marB="${emu(pad.y)}" anchor="${anchorOf(base.valign)}">`
        + lineXml('L', l) + lineXml('R', rt) + lineXml('T', t) + lineXml('B', b)
        + (fill ? solidFill(fill, opacity) : '<a:noFill/>') + '</a:tcPr>';
      return `<a:tc>${body}${props}</a:tc>`;
    }).join('');
    return `<a:tr h="${emu(grid.ys[r + 1] - grid.ys[r])}">${cells}</a:tr>`;
  }).join('');

  const box = { x: o.x, y: o.y, w: o.w, h: H, rotation: o.rotation ?? 0 };
  const f = frame(box, ctx.page);
  const rot = box.rotation ? ` rot="${angle(box.rotation)}"` : '';
  const xml = `<p:graphicFrame><p:nvGraphicFramePr>${nonVisual(o, ctx)}<p:cNvGraphicFramePr><a:graphicFrameLocks noGrp="1"/></p:cNvGraphicFramePr><p:nvPr/></p:nvGraphicFramePr>`
    + `<p:xfrm${rot}><a:off x="${f.x}" y="${f.y}"/><a:ext cx="${f.cx}" cy="${f.cy}"/></p:xfrm>`
    + `<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/table">`
    + `<a:tbl><a:tblPr firstRow="${cellRole(o, 0, 0).header ? 1 : 0}" bandRow="0"/><a:tblGrid>${cols}</a:tblGrid>${rows}</a:tbl>`
    + `</a:graphicData></a:graphic></p:graphicFrame>`;
  return { xml, bounds: boundsOf(box, ctx.page) };
}
