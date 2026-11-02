import type { RichText, Slide, TableObject } from '../../../core/model/types';
import { updateObject } from '../../../core/commands';
import { findSlide } from '../../../core/model/queries';
import {
  cellRect, cellTextStyle, findObject, insertRows, looksLikeGrid, parseGrid, pasteGrid, setCellText, tablePadding, tablePaint,
  type CellPos, type TableGrid,
} from '../../../core/objects';
import { useEditorStore } from '../../state/EditorContext';
import { tableSelection } from '../../state/tableSelection';
import { textEditing } from '../../state/textEditing';
import { useSlideLook } from '../../state/useSlideLook';
import type { Frame } from '../frame';
import { RichTextEditor, type LeaveDirection } from '../richtext/RichTextEditor';
import { gridRectFrame } from './tableFrame';

/**
 * 在画面上编辑表格的一格：编辑框盖在这一格的文字区上（画面里先不画这一格的字），和文本框的编辑框是同一个。
 *
 * - Tab / Shift+Tab 跳到下一格 / 上一格，在最后一格按 Tab 加一行（和 PowerPoint、Word 一样）；
 * - 光标在开头按 ↑ ←、在末尾按 ↓ → 跳到相邻的格子；
 * - 粘贴从 Excel、WPS 表格复制的一块数据时，从这一格开始铺开，不够的行列自动加上；
 * - Esc 结束编辑，这一格保持选中（再按 Esc 取消）。
 */
export function TableCellEditor({ slide, table, cell, grid, frame, caret }: {
  slide: Slide;
  table: TableObject;
  cell: CellPos;
  grid: TableGrid;
  /** 整个表格在画布上的框 */
  frame: Frame;
  caret?: [number, number];
}) {
  const store = useEditorStore();
  const { look, color } = useSlideLook(slide);
  const [r, c] = cell;
  const base = cellTextStyle(table, r, c, tablePaint(table, color));
  const pad = tablePadding(table);
  const rect = cellRect(grid, r, c);
  const area = gridRectFrame(frame, table, grid, { x: rect.x + pad.x, y: rect.y + pad.y, w: rect.w - pad.x * 2, h: rect.h - pad.y * 2 });

  /** 文档里最新的这个表格（编辑过程中表格会变） */
  const current = () => {
    const o = findObject(findSlide(store.getState().doc, slide.id) ?? slide, table.id);
    return o?.kind === 'table' ? o : null;
  };

  const goTo = (to: CellPos) => {
    store.sealHistory();
    textEditing.start(table.id, { cell: to });
  };

  const onTab = (dir: 1 | -1) => {
    const t = current();
    if (!t) return true;
    const cols = t.cols.length;
    const index = r * cols + c + dir;
    if (index < 0) return true;
    if (index >= t.cells.length * cols) {
      // 最后一格按 Tab：加一行，跳到新行的第一格
      const next = insertRows(t, t.cells.length);
      if (next === t) return true;
      store.dispatch(updateObject(slide.id, t.id, { rows: next.rows, cells: next.cells }, '插入行'));
    }
    goTo([Math.floor(index / cols), index % cols]);
    return true;
  };

  const onLeave = (dir: LeaveDirection) => {
    const t = current();
    if (!t) return false;
    const to: CellPos = dir === 'up' ? [r - 1, c] : dir === 'down' ? [r + 1, c] : dir === 'left' ? [r, c - 1] : [r, c + 1];
    if (to[0] < 0 || to[1] < 0 || to[0] >= t.cells.length || to[1] >= t.cols.length) return false;
    goTo(to);
    return true;
  };

  const onPasteText = (text: string) => {
    const t = current();
    if (!t || !looksLikeGrid(text)) return false;
    const next = pasteGrid(t, r, c, parseGrid(text));
    store.sealHistory();
    store.dispatch(updateObject(slide.id, t.id, { cols: next.cols, rows: next.rows, cells: next.cells }, '粘贴表格'));
    return true;
  };

  const onChange = (text: RichText, label: string, mergeKey?: string) => {
    const t = current();
    if (t) store.dispatch(updateObject(slide.id, t.id, { cells: setCellText(t, r, c, text).cells }, label, mergeKey));
  };

  const finish = () => {
    // 已经跳到别的格子了（Tab、方向键）：不是结束编辑
    const now = textEditing.get();
    if (now?.id !== table.id || now.cell?.join() !== cell.join()) return;
    store.sealHistory();
    // 结束编辑后这一格保持选中：接着可以改它的底色，再按 Esc 才取消
    tableSelection.set({ id: table.id, anchor: cell, focus: cell });
    textEditing.stop();
  };

  return (
    <RichTextEditor
      objectId={table.id}
      value={table.cells[r]?.[c]?.text ?? [{ runs: [] }]}
      base={base}
      look={look}
      color={color}
      center={area.center}
      width={area.w}
      height={area.h}
      angle={area.angle}
      k={frame.w / table.w}
      opacity={table.opacity ?? 1}
      selectAll={false}
      caret={caret}
      onChange={onChange}
      onFinish={finish}
      onUndo={() => { store.sealHistory(); store.undo(); }}
      onRedo={() => { store.sealHistory(); store.redo(); }}
      onTab={onTab}
      onLeave={onLeave}
      onPasteText={onPasteText}
    />
  );
}
