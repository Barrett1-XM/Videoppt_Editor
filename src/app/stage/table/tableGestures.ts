import type { ScreenPoint } from '../../../engine';
import type { TableObject } from '../../../core/model/types';
import { updateObject } from '../../../core/commands';
import { resizeColumn, setRowHeight, type CellPos, type TableGrid } from '../../../core/objects';
import { editTableCell } from '../../actions/table';
import { tableSelection } from '../../state/tableSelection';
import { textEditing } from '../../state/textEditing';
import type { Gesture, GestureContext } from '../gestures';
import { cellAtScreen, screenToGrid } from './tableFrame';

/**
 * 表格里的手势（表格已经选中以后）：
 * - 在格子里按下：不拖就是编辑这一格（光标落在点的位置）；拖过别的格子就是选中一块格子；
 * - 拖两列之间的竖线改列宽（两列此消彼长，表格总宽不变）；拖行下面的横线改行高。
 * 改列宽、行高的一次拖动只算一步撤销。
 */

/** 在格子里按下。client 是按下时鼠标在浏览器窗口里的位置（编辑框据此放光标） */
export function cellGesture(ctx: GestureContext, table: TableObject, grid: TableGrid, start: CellPos, client: [number, number]): Gesture {
  let selecting = false;
  return {
    update(p: ScreenPoint) {
      const cell = cellAtScreen(ctx.view, table, grid, p);
      if (!cell) return;
      if (!selecting && cell.join() === start.join()) return;
      if (!selecting) textEditing.stop();
      selecting = true;
      tableSelection.set({ id: table.id, anchor: start, focus: cell });
    },
    end() {
      if (!selecting) editTableCell(table, start, client);
    },
  };
}

/** 拖第 i 条竖线（第 i-1 列和第 i 列之间） */
export function columnGesture(ctx: GestureContext, table: TableObject, grid: TableGrid, i: number): Gesture {
  return {
    update(p: ScreenPoint) {
      const g = screenToGrid(ctx.view, table, grid, p);
      if (!g) return;
      const next = resizeColumn(table, i, g[0] - grid.xs[i]);
      ctx.store.dispatch(updateObject(ctx.slide.id, table.id, { cols: next.cols }, '调整列宽', 'table-col'));
    },
    end: () => ctx.store.sealHistory(),
  };
}

/** 拖第 r 行下面的横线（r 从 0 开始） */
export function rowGesture(ctx: GestureContext, table: TableObject, grid: TableGrid, r: number): Gesture {
  const height = grid.ys[r + 1] - grid.ys[r];
  return {
    update(p: ScreenPoint) {
      const g = screenToGrid(ctx.view, table, grid, p);
      if (!g) return;
      const next = setRowHeight(table, r, height + g[1] - grid.ys[r + 1]);
      ctx.store.dispatch(updateObject(ctx.slide.id, table.id, { rows: next.rows }, '调整行高', 'table-row'));
    },
    end: () => ctx.store.sealHistory(),
  };
}
