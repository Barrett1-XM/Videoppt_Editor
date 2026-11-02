import type { ScreenPoint, SlideView } from '../../../engine';
import type { TableObject } from '../../../core/model/types';
import { cellAt, objectBox, toLocal, type CellPos, type CellRange, type TableGrid } from '../../../core/objects';
import { framePoint, type Frame, type Px } from '../frame';

/**
 * 表格在画布上的几何：网格坐标（舞台单位，从表格左上角量起，y 向下）和画布像素、画面坐标之间的换算。
 * 单元格编辑框、拖列宽行高的手柄、选中格子的高亮都用它，跟着表格一起旋转。
 */

export const gridHeight = (grid: TableGrid) => grid.ys[grid.ys.length - 1];

/** 网格坐标换成画布像素（frame 是整个表格的选择框） */
export function gridToPx(frame: Frame, table: TableObject, grid: TableGrid, x: number, y: number): Px {
  const k = frame.w / table.w;
  return framePoint(frame, [(x - table.w / 2) * k, (y - gridHeight(grid) / 2) * k]);
}

/** 网格里一块矩形在画布上的框（跟着表格旋转） */
export function gridRectFrame(frame: Frame, table: TableObject, grid: TableGrid, r: { x: number; y: number; w: number; h: number }): Frame {
  const k = frame.w / table.w;
  const at = (x: number, y: number) => gridToPx(frame, table, grid, x, y);
  return {
    corners: [at(r.x, r.y), at(r.x + r.w, r.y), at(r.x + r.w, r.y + r.h), at(r.x, r.y + r.h)],
    center: at(r.x + r.w / 2, r.y + r.h / 2),
    w: r.w * k,
    h: r.h * k,
    angle: frame.angle,
  };
}

/** 一块格子（含两端）在网格里的矩形 */
export function rangeRect(grid: TableGrid, range: CellRange) {
  return {
    x: grid.xs[range.c0], y: grid.ys[range.r0],
    w: grid.xs[range.c1 + 1] - grid.xs[range.c0], h: grid.ys[range.r1 + 1] - grid.ys[range.r0],
  };
}

/** 画面上的一点（0～1）在表格网格里的位置；镜头和画面平面平行时总有值 */
export function screenToGrid(view: SlideView, table: TableObject, grid: TableGrid, p: ScreenPoint): [number, number] | null {
  const stage = view.stagePoint(p);
  if (!stage) return null;
  const local = toLocal(objectBox(table, gridHeight(grid)), stage);
  return [local[0] + table.w / 2, gridHeight(grid) / 2 - local[1]];
}

/** 画面上的一点落在表格的哪一格（在表格外面时取最近的格子） */
export function cellAtScreen(view: SlideView, table: TableObject, grid: TableGrid, p: ScreenPoint): CellPos | null {
  const g = screenToGrid(view, table, grid, p);
  return g ? cellAt(grid, g[0], g[1]) : null;
}
