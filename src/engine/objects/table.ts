import * as THREE from 'three';
import type { TableObject } from '../../core/model/types';
import {
  cellRole, cellTextStyle, isBandedRow, tableGrid, tablePadding, tablePaint, type CellPos, type TableGrid, type TablePaint,
} from '../../core/objects/table';
import { roundRect } from '../kit/canvas';
import type { LookStyle } from '../look';
import { makeSheet, sheetMesh } from './paint';
import { drawRich, layoutRich, loadRichFonts, type RichLayout } from './text';

/**
 * 表格画成一整张贴图：底色（卡片底板、表头、隔行、单元格自己的底色）→ 线 → 文字。
 * 行高要先量每一格文字有多高，再交给 core/objects/table.ts 的 tableGrid 算出网格。
 * 网格随结果一起返回，画面上点中哪一格、编辑框放在哪、拖列宽行高的手柄都用它。
 */

export interface BuiltTable {
  object: THREE.Object3D;
  w: number;
  h: number;
  grid: TableGrid;
}

export interface TableBuildOptions {
  /** 正在画面上编辑的那一格：编辑框盖在上面，这里不画它的字（格子照画） */
  hiddenCell?: CellPos | null;
}

/** 一格文字在格子里的竖直位置（相对格子顶部） */
function textTop(layout: RichLayout, cellTop: number, cellH: number, padY: number, valign: 'top' | 'middle' | 'bottom') {
  if (valign === 'top') return cellTop + padY;
  if (valign === 'bottom') return cellTop + cellH - padY - layout.height;
  return cellTop + (cellH - layout.height) / 2;
}

export async function buildTable(o: TableObject, style: LookStyle, options: TableBuildOptions = {}): Promise<BuiltTable> {
  const paint = tablePaint(o, (c) => style.color(c));
  const pad = tablePadding(o);
  const bases = o.cells.map((row, r) => row.map((_, c) => cellTextStyle(o, r, c, paint)));
  await Promise.all(o.cells.flatMap((row, r) => row.map((cell, c) => loadRichFonts(cell.text, bases[r][c], style))));

  const widths = o.cols.map((f) => Math.max(0.01, f * o.w - pad.x * 2));
  const layouts = o.cells.map((row, r) => row.map((cell, c) => layoutRich(cell.text, bases[r][c], widths[c], style)));
  const grid = tableGrid(o, layouts.map((row) => row.map((l) => l.height)));
  const H = grid.ys[grid.ys.length - 1];

  const sheet = makeSheet(o.w, H, paint.strongWidth + 0.02);
  const { g, px } = sheet;
  drawFills(g, o, grid, paint, style, px);
  drawRules(g, o, grid, paint, px);

  const hidden = options.hiddenCell;
  layouts.forEach((row, r) => row.forEach((layout, c) => {
    if (hidden && hidden[0] === r && hidden[1] === c) return;
    const top = textTop(layout, grid.ys[r], grid.ys[r + 1] - grid.ys[r], pad.y, bases[r][c].valign);
    drawRich(g, layout, (grid.xs[c] + pad.x) * px, top * px, px);
  }));

  const group = new THREE.Group();
  group.add(sheetMesh(sheet, o.opacity ?? 1));
  return { object: group, w: o.w, h: H, grid };
}

/** 底色：卡片底板 → 每一行（表头、隔行）→ 单元格自己的底色。卡片样式的圆角把所有底色裁进去 */
function drawFills(g: CanvasRenderingContext2D, o: TableObject, grid: TableGrid, paint: TablePaint, style: LookStyle, px: number) {
  const W = o.w * px, H = grid.ys[grid.ys.length - 1] * px;
  g.save();
  if (paint.radius > 0) {
    roundRect(g, 0, 0, W, H, Math.min(paint.radius * px, W / 2, H / 2));
    if (paint.cardFill) {
      g.fillStyle = paint.cardFill;
      g.fill();
    }
    g.clip();
  }
  o.cells.forEach((row, r) => {
    const y = grid.ys[r] * px, h = (grid.ys[r + 1] - grid.ys[r]) * px;
    const rowFill = cellRole(o, r, 0).header ? paint.headerFill : isBandedRow(o, r) ? paint.bandFill : null;
    if (rowFill) {
      g.fillStyle = rowFill;
      g.fillRect(0, y, W, h);
    }
    row.forEach((cell, c) => {
      if (!cell.fill) return;
      g.fillStyle = style.color(cell.fill);
      g.fillRect(grid.xs[c] * px, y, (grid.xs[c + 1] - grid.xs[c]) * px, h);
    });
  });
  g.restore();
}

/** 线：各样式不同。汇总行上面总有一条强调线 */
function drawRules(g: CanvasRenderingContext2D, o: TableObject, grid: TableGrid, paint: TablePaint, px: number) {
  const W = o.w * px;
  const last = grid.ys.length - 1;
  const role = (r: number) => cellRole(o, r, 0);
  const hasHeader = role(0).header;
  const hLine = (y: number, color: string, width: number) => {
    g.fillStyle = color;
    const t = width * px;
    // 上下边的线往里收，免得一半画到表格外面
    const top = Math.max(0, Math.min(grid.ys[last] * px - t, y * px - t / 2));
    g.fillRect(0, top, W, t);
  };
  const vLine = (x: number, color: string, width: number) => {
    g.fillStyle = color;
    const t = width * px;
    const left = Math.max(0, Math.min(W - t, x * px - t / 2));
    g.fillRect(left, 0, t, grid.ys[last] * px);
  };

  switch (paint.preset) {
    case 'grid':
      for (let r = 0; r <= last; r++) hLine(grid.ys[r], paint.rule, paint.ruleWidth);
      for (let c = 0; c < grid.xs.length; c++) vLine(grid.xs[c], paint.rule, paint.ruleWidth);
      if (hasHeader) hLine(grid.ys[1], paint.strong, paint.ruleWidth * 1.6);
      break;
    case 'clean':
      // 三线表：顶线、表头下的线、底线用强调色，中间的行之间用细线
      for (let r = 1; r < last; r++) if (!(hasHeader && r === 1)) hLine(grid.ys[r], paint.rule, paint.ruleWidth);
      hLine(grid.ys[0], paint.strong, paint.strongWidth);
      if (hasHeader && last > 1) hLine(grid.ys[1], paint.strong, paint.ruleWidth * 1.6);
      hLine(grid.ys[last], paint.strong, paint.strongWidth);
      break;
    case 'card':
      for (let r = 1; r < last; r++) if (!(hasHeader && r === 1)) hLine(grid.ys[r], paint.rule, paint.ruleWidth);
      break;
    default:
      for (let r = 1; r <= last; r++) if (!(hasHeader && r === 1)) hLine(grid.ys[r], paint.rule, paint.ruleWidth);
  }
  const totalRow = o.cells.findIndex((_, r) => role(r).total);
  if (totalRow > 0) hLine(grid.ys[totalRow], paint.strong, paint.ruleWidth * 1.8);
}
