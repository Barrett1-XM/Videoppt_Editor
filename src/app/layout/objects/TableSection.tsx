import type { Slide, TableDesign, TableObject, TablePreset } from '../../../core/model/types';
import { TABLE_PRESETS, cellsIn, resolveTableDesign } from '../../../core/objects';
import { useEditorStore } from '../../state/EditorContext';
import { useTableSelection } from '../../state/tableSelection';
import { useTextEditing } from '../../state/textEditing';
import {
  activeRange, deleteTableCols, deleteTableRows, distributeTableColumns, distributeTableRows, insertTableCols, insertTableRows, setCellFill,
  setTableDesign,
} from '../../actions/table';
import { ColorPicker } from '../../ui/ColorPicker';
import { Icon, type IconName } from '../../ui/Icon';
import { PanelSection } from '../../ui/PanelSection';

/** 样式选择里的小示意图：同一张 3×3 的表格按各样式画 */
function PresetPreview({ preset }: { preset: TablePreset }) {
  const rows = [3, 11, 19];
  return (
    <svg width="44" height="28" viewBox="0 0 44 28" aria-hidden="true">
      {preset === 'card' && <rect x="1" y="1" width="42" height="26" rx="4" className="tp-card" />}
      {(preset === 'band' || preset === 'card') && <rect x="1" y="1" width="42" height="8" rx={preset === 'card' ? 3 : 0} className="tp-head" />}
      {preset === 'grid' && <rect x="1" y="1" width="42" height="8" className="tp-head soft" />}
      {(preset === 'band' || preset === 'grid') && <rect x="1" y="18" width="42" height="9" className="tp-band" />}
      {preset === 'clean' && <>
        <rect x="1" y="1" width="42" height="1.6" className="tp-strong" />
        <rect x="1" y="9" width="42" height="1" className="tp-strong" />
        <rect x="1" y="25.4" width="42" height="1.6" className="tp-strong" />
      </>}
      {preset === 'grid' && <>
        <rect x="1" y="1" width="42" height="26" className="tp-frame" />
        <path d="M15 1 V27 M29 1 V27 M1 9 H43 M1 18 H43" className="tp-rule" />
      </>}
      {(preset === 'band' || preset === 'card') && <path d="M1 18 H43" className="tp-rule" />}
      {rows.map((y, r) => [5, 19, 33].map((x) => (
        <rect key={`${r}-${x}`} x={x} y={y + 2} width="7" height="2" rx="1" className={r === 0 && preset !== 'clean' && preset !== 'grid' ? 'tp-text on' : 'tp-text'} />
      )))}
    </svg>
  );
}

const OPTIONS: readonly { id: keyof Pick<TableDesign, 'header' | 'banded' | 'firstCol' | 'total'>; label: string }[] = [
  { id: 'header', label: '表头行' },
  { id: 'banded', label: '隔行底色' },
  { id: 'firstCol', label: '第一列加粗' },
  { id: 'total', label: '汇总行' },
];

const ROW_COL: readonly { icon: IconName; label: string; run: (s: ReturnType<typeof useEditorStore>) => void }[] = [
  { icon: 'rowAbove', label: '在上方插入行', run: (s) => insertTableRows(s, 'above') },
  { icon: 'rowBelow', label: '在下方插入行', run: (s) => insertTableRows(s, 'below') },
  { icon: 'colLeft', label: '在左侧插入列', run: (s) => insertTableCols(s, 'left') },
  { icon: 'colRight', label: '在右侧插入列', run: (s) => insertTableCols(s, 'right') },
  { icon: 'rowDelete', label: '删除行', run: deleteTableRows },
  { icon: 'colDelete', label: '删除列', run: deleteTableCols },
];

/**
 * 表格：样式（色带、简洁、网格、卡片）和选项（表头、隔行、第一列、汇总行）、主色，
 * 插入删除行列、平均分布，格子底色。行列操作和底色按"当前的格子"（正在编辑的那一格、选中的那几格）来，
 * 没有当前格子时插入加在最后、底色改整个表格。规则在 actions/table.ts。
 */
export function TableSection({ slide, table }: { slide: Slide; table: TableObject }) {
  const store = useEditorStore();
  // 当前的格子来自编辑状态和表格里的选择，它们变了要重画
  useTableSelection();
  useTextEditing();
  const design = resolveTableDesign(table.design);
  const range = activeRange(table);
  const fills = cellsIn(range ?? { r0: 0, c0: 0, r1: table.cells.length - 1, c1: table.cols.length - 1 }).map(([r, c]) => table.cells[r][c].fill);
  const fill = fills.every((f) => f === fills[0]) ? fills[0] ?? 'none' : 'none';
  const scope = range ? (range.r0 === range.r1 && range.c0 === range.c1 ? '这一格' : '选中的格子') : '所有格子';

  return (
    <PanelSection title={`表格（${table.cells.length} 行 × ${table.cols.length} 列）`}>
      <div className="chip-grid four table-presets" role="radiogroup" aria-label="表格样式">
        {TABLE_PRESETS.map((p) => {
          const on = design.preset === p.id;
          return (
            <button key={p.id} type="button" role="radio" aria-checked={on} className={'chip preset-chip' + (on ? ' on' : '')}
              onClick={() => setTableDesign(store, { preset: p.id }, '表格样式')}>
              <PresetPreview preset={p.id} />
              <span>{p.label}</span>
            </button>
          );
        })}
      </div>

      <div className="check-grid">
        {OPTIONS.map((o) => (
          <label key={o.id} className="check">
            <input type="checkbox" checked={design[o.id]} onChange={(e) => setTableDesign(store, { [o.id]: e.target.checked }, o.label)} />
            {o.label}
          </label>
        ))}
      </div>

      <div className="field inline color-field">
        <span className="label">表格主色</span>
        <ColorPicker label="表格主色" slide={slide} value={design.color}
          onChange={(c, live) => c !== 'none' && setTableDesign(store, { color: c }, '表格主色', live ? 'table-color' : undefined)}
          onCommit={store.sealHistory} />
      </div>

      <div className="tool-row table-actions">
        <div className="seg" role="group" aria-label="行和列">
          {ROW_COL.map((a) => (
            <button key={a.icon} type="button" className="seg-btn" title={a.label} aria-label={a.label} onClick={() => a.run(store)}>
              <Icon name={a.icon} size={15} />
            </button>
          ))}
        </div>
      </div>
      <div className="row">
        <button type="button" className="btn small" onClick={() => distributeTableColumns(store)}>各列一样宽</button>
        <button type="button" className="btn small" onClick={() => distributeTableRows(store)}>各行一样高</button>
      </div>

      <div className="field inline color-field">
        <span className="label">底色（{scope}）</span>
        <ColorPicker label={`底色（${scope}）`} slide={slide} value={fill} allowNone
          onChange={(c, live) => setCellFill(store, c === 'none' ? undefined : c, live ? 'cell-fill' : undefined)} onCommit={store.sealHistory} />
      </div>
      <p className="hint">点格子直接打字，Tab 跳到下一格；在格子间拖动可以选中几格。从 Excel、WPS 表格复制的数据可以直接粘贴。</p>
    </PanelSection>
  );
}
