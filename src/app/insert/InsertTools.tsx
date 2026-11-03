import { useRef, useState, type ReactNode } from 'react';
import type { SlideObject } from '../../core/model/types';
import {
  CHART_TYPES, DIAGRAM_LAYOUTS, LINE_PRESETS, SHAPES, TEXT_PRESETS, createChart, createDiagram, createLine, createShape, createTable, createText,
  type LinePreset,
} from '../../core/objects';
import { useEditorStore } from '../state/EditorContext';
import { textEditing } from '../state/textEditing';
import { dialogs } from '../state/dialogs';
import { insertAtCenter, insertImageFile } from '../actions/objects';
import { MODEL_MAX_MB, insertModelFile, insertSampleModel, insertVideoFile } from '../actions/media';
import { VIDEO_MAX_MB } from '../../core/objects';
import { Popover } from '../ui/Popover';
import { Icon, type IconName } from '../ui/Icon';
import { ToolButton, ToolFace } from '../ui/ToolButton';
import { IconLibrary } from './IconLibrary';
import { ChartPreview, DiagramPreview, ShapePreview } from './previews';
import { TablePicker } from './TablePicker';

/*
 * 功能区"插入"组：文本、形状、图片、表格、图表、图示、图标，每样一个按钮。
 * 插入到当前页的画面中间并选中；文本框插入后直接进入打字（示例文字全选，打字就替换掉）。
 */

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
 * 一个带下拉面板的插入按钮。children 拿到 insert：插入这些元素并关掉面板。
 */
function InsertTool({ icon, label, title, width, children }: {
  icon: IconName;
  label: string;
  title: string;
  width?: 'wide';
  children: (insert: (objects: SlideObject[], undoLabel: string) => void, close: () => void) => ReactNode;
}) {
  const store = useEditorStore();
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  const insert = (objects: SlideObject[], undoLabel: string) => {
    close();
    insertAtCenter(store, objects, undoLabel);
  };
  return (
    <Popover label={title} triggerClass="tool" align="start" open={open} onOpenChange={setOpen}
      trigger={<ToolFace icon={icon} label={label} menu />}>
      <div className={'popover-body insert-menu' + (width ? ' ' + width : '')}>{children(insert, close)}</div>
    </Popover>
  );
}

function TextTool() {
  return (
    <InsertTool icon="text" label="文本" title="插入文本框">
      {(insert) => (
        <>
          <p className="popover-title">文本框</p>
          <div className="insert-texts">
            {TEXT_PRESETS.map((p) => (
              <button key={p.id} className={`insert-text ${p.id}`} onClick={() => {
                const o = createText(p.id);
                insert([o], '插入文字');
                textEditing.start(o.id, { selectAll: true });
              }}>
                {p.sample}
              </button>
            ))}
          </div>
          <p className="hint">插入后直接打字；双击形状也能在里面写字。</p>
        </>
      )}
    </InsertTool>
  );
}

function ShapeTool() {
  return (
    <InsertTool icon="shapes" label="形状" title="插入形状和线条">
      {(insert) => (
        <>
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
        </>
      )}
    </InsertTool>
  );
}

function TableTool() {
  return (
    <InsertTool icon="table" label="表格" title="插入表格">
      {(insert) => (
        <>
          <p className="popover-title">选择行数和列数</p>
          <TablePicker onPick={(rows, cols) => insert([createTable(rows, cols)], '插入表格')} />
        </>
      )}
    </InsertTool>
  );
}

function ChartTool() {
  return (
    <InsertTool icon="chart" label="图表" title="插入图表">
      {(insert, close) => (
        <>
          <p className="popover-title">图表</p>
          <div className="insert-charts">
            {CHART_TYPES.map((t) => (
              <button key={t.id} className="insert-cell chart" title={t.label} onClick={() => insert([createChart(t.id)], '插入图表')}>
                <ChartPreview chart={t.id} />
                <span>{t.label}</span>
              </button>
            ))}
          </div>
          <button className="btn small insert-ai" onClick={() => { close(); dialogs.open('ai-chart'); }}>
            <Icon name="sparkles" size={14} />从一段文字生成图表…
          </button>
        </>
      )}
    </InsertTool>
  );
}

function DiagramTool() {
  return (
    <InsertTool icon="diagram" label="图示" title="插入智能图示：流程、循环、层级……" width="wide">
      {(insert) => (
        <>
          <p className="popover-title">智能图示</p>
          <div className="insert-diagrams">
            {DIAGRAM_LAYOUTS.map((l) => (
              <button key={l.id} className="insert-cell diagram" title={l.description} onClick={() => insert([createDiagram(l.id)], '插入图示')}>
                <DiagramPreview layout={l.id} />
                <span>{l.label}</span>
              </button>
            ))}
          </div>
        </>
      )}
    </InsertTool>
  );
}

/** 图片：直接打开选文件；拖进画面、粘贴也可以 */
function ImageTool() {
  const store = useEditorStore();
  const fileRef = useRef<HTMLInputElement>(null);
  return (
    <>
      <ToolButton icon="image" label="图片" title="插入图片（也可以直接拖进画面，或复制后按 Ctrl+V 粘贴）"
        onClick={() => fileRef.current?.click()} />
      <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => {
        const f = e.target.files?.[0];
        e.target.value = '';
        if (f) void insertImageFile(store, f);
      }} />
    </>
  );
}

/**
 * 插入素材文件（视频、3D 模型）的按钮：下拉面板里说明支持什么文件、选文件、显示读取进度和错误。
 * extra 是面板里额外的按钮（3D 模型的"先用示意产品"）。
 */
function FileInsertTool({ icon, label, title, accept, hint, pick, extra }: {
  icon: IconName;
  label: string;
  title: string;
  accept: string;
  hint: string;
  pick: (file: File) => Promise<void>;
  extra?: (close: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const choose = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setError('');
    try {
      await pick(file);
      setOpen(false);
    } catch (e) {
      setError((e as Error).message || String(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Popover label={title} triggerClass="tool" align="start" open={open} onOpenChange={(v) => { setOpen(v); if (v) setError(''); }}
      trigger={<ToolFace icon={icon} label={label} menu />}>
      <div className="popover-body insert-menu insert-file">
        <p className="popover-title">{title}</p>
        <p className="hint">{hint}</p>
        <button className="btn small primary" disabled={busy} onClick={() => fileRef.current?.click()}>
          <Icon name="upload" size={14} />{busy ? '正在读取…' : '选择文件…'}
        </button>
        <input ref={fileRef} type="file" accept={accept} hidden onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          void choose(f);
        }} />
        {extra?.(() => setOpen(false))}
        {error && <p className="form-error" role="alert">{error}</p>}
      </div>
    </Popover>
  );
}

function VideoTool() {
  const store = useEditorStore();
  return (
    <FileInsertTool icon="video" label="视频" title="插入视频" accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov,.m4v"
      hint={`MP4（H.264）、WebM 或 MOV，不超过 ${VIDEO_MAX_MB} MB。插入后可以裁剪开头结尾、设置单击播放、循环、静音。`}
      pick={(f) => insertVideoFile(store, f)} />
  );
}

function ModelTool() {
  const store = useEditorStore();
  return (
    <FileInsertTool icon="box" label="3D 模型" title="插入 3D 模型" accept=".glb,model/gltf-binary"
      hint={`.glb 格式，不超过 ${MODEL_MAX_MB} MB。放上去以后可以转角度、慢慢自转；.gltf、.obj、.fbx 可以先用 Blender 导出成 .glb。`}
      pick={(f) => insertModelFile(store, f)}
      extra={(close) => (
        <button className="btn small ghost" onClick={() => { close(); insertSampleModel(store); }}>
          <Icon name="box" size={14} />先用示意产品
        </button>
      )} />
  );
}

function IconTool() {
  const [library, setLibrary] = useState(false);
  return (
    <>
      <ToolButton icon="icons" label="图标" title="从图标库插入图标" onClick={() => setLibrary(true)} />
      {library && <IconLibrary onClose={() => setLibrary(false)} />}
    </>
  );
}

/** 功能区"插入"组的全部按钮 */
export function InsertTools() {
  return (
    <>
      <TextTool />
      <ShapeTool />
      <ImageTool />
      <VideoTool />
      <ModelTool />
      <TableTool />
      <ChartTool />
      <DiagramTool />
      <IconTool />
    </>
  );
}
