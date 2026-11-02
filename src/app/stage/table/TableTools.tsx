import type { PointerEvent as ReactPointerEvent } from 'react';
import type { TableObject } from '../../../core/model/types';
import { cellRange, clampRange, type TableGrid } from '../../../core/objects';
import type { TableSelection } from '../../state/tableSelection';
import { polygonPoints, type Frame } from '../frame';
import { gridHeight, gridRectFrame, gridToPx, rangeRect } from './tableFrame';

/** 拖列宽、行高的手柄有多粗（像素）：线本身很细，手柄放宽一些好抓 */
const GRIP_PX = 9;

/**
 * 选中表格以后画在表格上的东西：选中的那一块格子的高亮，和拖列宽（两列之间的竖线）、
 * 行高（两行之间的横线）的手柄。手柄是透明的，鼠标移上去光标变成双向箭头。
 * 表格外框上的线不放手柄：那里是改整个表格大小的手柄（拖下边按比例改所有行高）。
 */
export function TableTools({ table, grid, frame, selection, onColumnDown, onRowDown }: {
  table: TableObject;
  grid: TableGrid;
  /** 整个表格在画布上的框 */
  frame: Frame;
  selection: TableSelection | null;
  onColumnDown(i: number, e: ReactPointerEvent): void;
  onRowDown(r: number, e: ReactPointerEvent): void;
}) {
  const H = gridHeight(grid);
  const range = selection?.id === table.id ? clampRange(table, cellRange(selection.anchor, selection.focus)) : null;
  const highlight = range ? gridRectFrame(frame, table, grid, rangeRect(grid, range)) : null;

  /** 一条线上的手柄：放在线的中点，沿表格的方向转 */
  const grip = (from: [number, number], to: [number, number], vertical: boolean) => {
    const a = gridToPx(frame, table, grid, ...from), b = gridToPx(frame, table, grid, ...to);
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return {
      left: (a[0] + b[0]) / 2,
      top: (a[1] + b[1]) / 2,
      width: vertical ? GRIP_PX : length,
      height: vertical ? length : GRIP_PX,
      transform: `translate(-50%, -50%) rotate(${frame.angle}rad)`,
    };
  };

  return (
    <>
      {highlight && (
        <svg className="sel-lines" width="100%" height="100%" aria-hidden="true">
          <polygon className="table-range" points={polygonPoints(highlight)} />
        </svg>
      )}
      {grid.xs.slice(1, -1).map((x, i) => (
        <span key={`c${i}`} className="table-grip col" title="拖动调整列宽" style={grip([x, 0], [x, H], true)}
          onPointerDown={(e) => onColumnDown(i + 1, e)} />
      ))}
      {grid.ys.slice(1, -1).map((y, r) => (
        <span key={`r${r}`} className="table-grip row" title="拖动调整行高" style={grip([0, y], [table.w, y], false)}
          onPointerDown={(e) => onRowDown(r, e)} />
      ))}
    </>
  );
}
