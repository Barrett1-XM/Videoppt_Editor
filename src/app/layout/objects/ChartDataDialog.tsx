import { useEffect, useRef, useState, type ClipboardEvent, type KeyboardEvent } from 'react';
import type { ChartObject, Slide } from '../../../core/model/types';
import { updateObject } from '../../../core/commands';
import { CHART_MAX_CATEGORIES, CHART_MAX_SERIES, chartFromGrid, chartToGrid, isCartesian, parseChartNumber, parseGrid } from '../../../core/objects';
import { useEditorStore } from '../../state/EditorContext';
import { Modal } from '../../ui/Modal';
import { Icon } from '../../ui/Icon';

type Grid = string[][];

const MAX_ROWS = CHART_MAX_CATEGORIES + 1;
const MAX_COLS = CHART_MAX_SERIES + 1;

/** 把一块数据从 (r, c) 开始铺进表格，不够的行列补上（不超过上限） */
function pasteInto(grid: Grid, r: number, c: number, block: readonly string[][]): Grid {
  const rows = Math.min(MAX_ROWS, Math.max(grid.length, r + block.length));
  const cols = Math.min(MAX_COLS, Math.max(grid[0].length, c + Math.max(...block.map((b) => b.length))));
  return Array.from({ length: rows }, (_, i) => Array.from({ length: cols }, (_, j) => block[i - r]?.[j - c] ?? grid[i]?.[j] ?? ''));
}

/**
 * 编辑图表数据：像 Excel 一样的小表格，第一行是系列名，第一列是分类，其余是数值。
 * 每改一格画面里的图表就跟着变（整个对话框里的修改合并成一步撤销）；
 * 可以从 Excel、WPS 表格复制一块数据粘贴进来，从粘贴的那一格开始铺开。
 */
export function ChartDataDialog({ slide, chart, onClose }: { slide: Slide; chart: ChartObject; onClose(): void }) {
  const store = useEditorStore();
  const [grid, setGrid] = useState<Grid>(() => chartToGrid(chart.data));
  const tableRef = useRef<HTMLTableElement>(null);
  const pie = !isCartesian(chart.chart);

  const commit = (next: Grid) => {
    setGrid(next);
    const data = chartFromGrid(next, chart.data);
    if (data) store.dispatch(updateObject(slide.id, chart.id, { data }, '编辑图表数据', 'chart-data'));
  };

  // 关闭时结束合并，之后的修改是新的一步
  useEffect(() => () => store.sealHistory(), [store]);

  const setCell = (r: number, c: number, value: string) => commit(grid.map((row, i) => (i === r ? row.map((v, j) => (j === c ? value : v)) : row)));
  const addRow = () => grid.length < MAX_ROWS && commit([...grid, grid[0].map(() => '')]);
  const addCol = () => grid[0].length < MAX_COLS && commit(grid.map((row, i) => [...row, i === 0 ? `系列 ${row.length}` : '']));
  const removeRow = (r: number) => grid.length > 2 && commit(grid.filter((_, i) => i !== r));
  const removeCol = (c: number) => grid[0].length > 2 && commit(grid.map((row) => row.filter((_, j) => j !== c)));

  const onPaste = (r: number, c: number) => (e: ClipboardEvent<HTMLInputElement>) => {
    const text = e.clipboardData.getData('text/plain');
    if (!/[\t\n]/.test(text.replace(/\n$/, ''))) return; // 一个值：交给输入框自己粘贴
    e.preventDefault();
    commit(pasteInto(grid, r, c, parseGrid(text)));
  };

  /** 回车跳到下一行的同一列（和 Excel 一样） */
  const onKeyDown = (r: number, c: number) => (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    if (r + 1 >= grid.length) addRow();
    requestAnimationFrame(() => tableRef.current?.querySelector<HTMLInputElement>(`input[data-cell="${r + 1}-${c}"]`)?.focus());
  };

  const cellClass = (r: number, c: number) => {
    if (r === 0 || c === 0) return 'head';
    const v = grid[r][c].trim();
    return v && parseChartNumber(v) === null ? 'bad' : '';
  };

  return (
    <Modal title="编辑图表数据" onClose={onClose} docked>
      <p className="hint">
        第一行是系列名，第一列是分类（横轴上的年份、项目）。{pie && '饼图、环形图只用第一列数值。'}
        可以从 Excel、WPS 表格复制一块数据，点一格粘贴进来。
      </p>
      <div className="data-grid-wrap">
        <table className="data-grid" ref={tableRef}>
          <thead>
            <tr>
              <th />
              {grid[0].map((_, c) => (
                <th key={c}>
                  {c > 0 && grid[0].length > 2 && (
                    <button type="button" className="icon-btn sm" title="删除这一列" aria-label={`删除第 ${c} 个系列`} onClick={() => removeCol(c)}>
                      <Icon name="close" size={12} />
                    </button>
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {grid.map((row, r) => (
              <tr key={r}>
                <th>
                  {r > 0 && grid.length > 2 && (
                    <button type="button" className="icon-btn sm" title="删除这一行" aria-label={`删除第 ${r} 个分类`} onClick={() => removeRow(r)}>
                      <Icon name="close" size={12} />
                    </button>
                  )}
                </th>
                {row.map((v, c) => (
                  <td key={c} className={cellClass(r, c) + (pie && c > 1 ? ' unused' : '')}>
                    {r === 0 && c === 0 ? <span className="corner">分类 \ 系列</span> : (
                      <input data-cell={`${r}-${c}`} value={v} inputMode={r > 0 && c > 0 ? 'decimal' : undefined}
                        aria-label={r === 0 ? `系列 ${c} 的名字` : c === 0 ? `第 ${r} 个分类` : `${grid[r][0] || r} · ${grid[0][c] || c}`}
                        onChange={(e) => setCell(r, c, e.target.value)} onPaste={onPaste(r, c)} onKeyDown={onKeyDown(r, c)} />
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="row data-grid-actions">
        <button type="button" className="btn small" onClick={addRow} disabled={grid.length >= MAX_ROWS}><Icon name="rowBelow" size={14} />添加分类</button>
        <button type="button" className="btn small" onClick={addCol} disabled={grid[0].length >= MAX_COLS}><Icon name="colRight" size={14} />添加系列</button>
        <span className="spacer" />
        <button type="button" className="btn small primary" onClick={onClose}>完成</button>
      </div>
    </Modal>
  );
}
