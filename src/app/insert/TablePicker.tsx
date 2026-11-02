import { useState } from 'react';
import { TABLE_PICKER_COLS, TABLE_PICKER_ROWS } from '../../core/objects';

/**
 * 插入表格的网格选择器（和 PowerPoint、WPS 一样）：鼠标划过选出几行几列，点一下插入。
 * 也可以用方向键挑、回车插入。
 */
export function TablePicker({ onPick }: { onPick(rows: number, cols: number): void }) {
  const [size, setSize] = useState<[number, number]>([3, 3]);
  const [rows, cols] = size;
  const move = (dr: number, dc: number) =>
    setSize(([r, c]) => [Math.max(1, Math.min(TABLE_PICKER_ROWS, r + dr)), Math.max(1, Math.min(TABLE_PICKER_COLS, c + dc))]);

  return (
    <div className="table-picker">
      <div className="table-picker-grid" role="grid" aria-label="选择表格的行数和列数" tabIndex={0}
        style={{ gridTemplateColumns: `repeat(${TABLE_PICKER_COLS}, 1fr)` }}
        onKeyDown={(e) => {
          const step: Record<string, [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
          if (step[e.key]) { e.preventDefault(); move(...step[e.key]); }
          if (e.key === 'Enter') { e.preventDefault(); onPick(rows, cols); }
        }}>
        {Array.from({ length: TABLE_PICKER_ROWS * TABLE_PICKER_COLS }, (_, i) => {
          const r = Math.floor(i / TABLE_PICKER_COLS) + 1, c = (i % TABLE_PICKER_COLS) + 1;
          const on = r <= rows && c <= cols;
          return (
            <button key={i} type="button" tabIndex={-1} className={'table-picker-cell' + (on ? ' on' : '')} aria-label={`${r} 行 ${c} 列`}
              onPointerEnter={() => setSize([r, c])} onFocus={() => setSize([r, c])} onClick={() => onPick(r, c)} />
          );
        })}
      </div>
      <p className="table-picker-label">{rows} 行 × {cols} 列</p>
    </div>
  );
}
