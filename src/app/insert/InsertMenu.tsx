import { useRef, useState } from 'react';
import type { SlideObject } from '../../core/model/types';
import {
  CHART_TYPES, DIAGRAM_LAYOUTS, LINE_PRESETS, SHAPES, TEXT_PRESETS, createChart, createDiagram, createLine, createShape, createTable, createText,
  type LinePreset,
} from '../../core/objects';
import { useEditorStore } from '../state/EditorContext';
import { textEditing } from '../state/textEditing';
import { dialogs } from '../state/dialogs';
import { insertAtCenter, insertImageFile } from '../actions/objects';
import { Popover } from '../ui/Popover';
import { Icon } from '../ui/Icon';
import { IconLibrary } from './IconLibrary';
import { ChartPreview, DiagramPreview, ShapePreview } from './previews';
import { TablePicker } from './TablePicker';

/** 线条预设的小预览：线 + 端点 */
function LinePreview({ preset }: { preset: LinePreset }) {
  const arrow = (x: number, dir: 1 | -1) => <path d={`M${x - dir * 5} 7 L${x} 12 L${x - dir * 5} 17`} />;
  return (
    <svg width="40" height="24" viewBox="0 0 40 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 12 H36" strokeDasharray={preset === 'dashed' ? '5 4' : undefined} />
      {(preset === 'arrow' || preset === 'double-arrow') && arrow(36, 1)}
      {preset === 'double-arrow' && arrow(4, -1)}
    </svg>
  );
}

/**
 * 工具栏的"插入"菜单：文字、形状、线条、表格、图表、智能图示、图片、图标，以及页码和页脚。插入到当前页的画面中间并选中；
 * 文本框插入后直接进入打字（示例文字全选，打字就替换掉）。
 */
export function InsertMenu() {
  const store = useEditorStore();
  const [open, setOpen] = useState(false);
  const [library, setLibrary] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const insert = (objects: SlideObject[], label: string) => {
    setOpen(false);
    insertAtCenter(store, objects, label);
  };
  const insertText = (preset: (typeof TEXT_PRESETS)[number]['id']) => {
    const o = createText(preset);
    insert([o], '插入文字');
    textEditing.start(o.id, { selectAll: true });
  };

  return (
    <>
      <Popover label="插入文字、形状、表格、图表、图片、图标" open={open} onOpenChange={setOpen} trigger={<><Icon name="insert" />插入</>}>
        <div className="popover-body wide insert-menu">
          <p className="popover-title">文字</p>
          <div className="insert-texts">
            {TEXT_PRESETS.map((p) => (
              <button key={p.id} className={`insert-text ${p.id}`} onClick={() => insertText(p.id)}>{p.sample}</button>
            ))}
          </div>

          <p className="popover-title">形状</p>
          <div className="insert-grid">
            {SHAPES.map((s) => (
              <button key={s.id} className="insert-cell" title={s.label} aria-label={s.label} onClick={() => insert([createShape(s.id)], '插入形状')}>
                <ShapePreview shape={s.id} />
              </button>
            ))}
          </div>

          <p className="popover-title">线条</p>
          <div className="insert-lines">
            {LINE_PRESETS.map((p) => (
              <button key={p.id} className="insert-cell wide" title={p.label} aria-label={p.label} onClick={() => insert([createLine(p.id)], '插入线条')}>
                <LinePreview preset={p.id} />
              </button>
            ))}
          </div>

          <p className="popover-title">表格</p>
          <TablePicker onPick={(rows, cols) => insert([createTable(rows, cols)], '插入表格')} />

          <p className="popover-title">图表</p>
          <div className="insert-charts">
            {CHART_TYPES.map((t) => (
              <button key={t.id} className="insert-cell chart" title={t.label} onClick={() => insert([createChart(t.id)], '插入图表')}>
                <ChartPreview chart={t.id} />
                <span>{t.label}</span>
              </button>
            ))}
          </div>
          <button className="btn small insert-ai" onClick={() => { setOpen(false); dialogs.open('ai-chart'); }}>
            <Icon name="sparkles" size={14} />从文字生成图表…
          </button>

          <p className="popover-title">智能图示</p>
          <div className="insert-diagrams">
            {DIAGRAM_LAYOUTS.map((l) => (
              <button key={l.id} className="insert-cell diagram" title={l.description} onClick={() => insert([createDiagram(l.id)], '插入图示')}>
                <DiagramPreview layout={l.id} />
                <span>{l.label}</span>
              </button>
            ))}
          </div>

          <p className="popover-title">图片和图标</p>
          <div className="insert-actions">
            <button className="btn small" onClick={() => fileRef.current?.click()}><Icon name="image" size={14} />上传图片</button>
            <button className="btn small" onClick={() => { setOpen(false); setLibrary(true); }}><Icon name="icons" size={14} />图标库</button>
          </div>
          <p className="hint">图片也可以直接拖进画面，或者复制后按 Ctrl+V 粘贴。</p>

          <p className="popover-title">每一页</p>
          <div className="insert-actions">
            <button className="btn small" onClick={() => { setOpen(false); dialogs.open('footer'); }}><Icon name="hash" size={14} />页码和页脚…</button>
          </div>
          <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) { setOpen(false); void insertImageFile(store, f); }
          }} />
        </div>
      </Popover>
      {library && <IconLibrary onClose={() => setLibrary(false)} />}
    </>
  );
}
