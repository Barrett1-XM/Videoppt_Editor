import { useRef, useState, type DragEvent } from 'react';
import { insertSlides, replaceDocument } from '../../core/commands';
import { ImportError, importPptx, type ImportSummary } from '../../services/import/pptx/PptxImporter';
import { readImageBytes } from '../../services/platform/readImageFile';
import { useEditorStore } from '../state/EditorContext';
import { dialogs } from '../state/dialogs';
import { Icon } from '../ui/Icon';
import { Modal } from '../ui/Modal';

type Target = 'replace' | 'append';

const TARGETS: readonly { id: Target; label: string; note: string }[] = [
  { id: 'replace', label: '作为新演示打开', note: '替换现在的演示（Ctrl+Z 可以找回）' },
  { id: 'append', label: '加到当前演示后面', note: '按当前演示的画面比例摆放' },
];

/** 导入的图片最长边（和插入图片一样，够清楚又不撑爆本地存储） */
const IMAGE_SIDE = 1920;

/**
 * 导入 PowerPoint：选文件或拖进来，读完直接放进编辑器（可撤销），再告诉用户导入了什么、哪些没法完全还原。
 * 导入后可以接着"发布会化"：把普通页面换成发布会风格的智能页面。
 */
export function ImportDialog({ onClose }: { onClose: () => void }) {
  const store = useEditorStore();
  const [target, setTarget] = useState<Target>('replace');
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [done, setDone] = useState<{ name: string; summary: ImportSummary } | null>(null);
  const [over, setOver] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const abort = useRef<AbortController | null>(null);
  const busy = progress !== null;

  const run = async (file: File) => {
    if (busy) return;
    setError('');
    setDone(null);
    setProgress(0);
    const ctrl = new AbortController();
    abort.current = ctrl;
    try {
      const { doc: current, selectedId } = store.getState();
      const append = target === 'append';
      const { doc, summary } = await importPptx(new Uint8Array(await file.arrayBuffer()), file.name, {
        aspect: append ? current.aspect ?? '16:9' : undefined,
        image: (bytes, mime) => readImageBytes(bytes, mime, IMAGE_SIDE),
        signal: ctrl.signal,
        onProgress: (d, total) => setProgress(d / total),
      });
      if (append) {
        // 导入的页带上自己的风格（导入演示的整体风格），免得跟着当前演示变
        const slides = doc.slides.map((s) => (s.look ? s : { ...s, look: doc.theme.look }));
        store.dispatch(insertSlides(slides, current.slides[current.slides.length - 1]?.id ?? selectedId, '导入 PowerPoint'));
      } else {
        store.dispatch(replaceDocument(doc, '导入 PowerPoint'));
      }
      setDone({ name: file.name, summary });
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setError(e instanceof ImportError ? e.message : `导入失败：${(e as Error).message || e}`);
    } finally {
      setProgress(null);
      abort.current = null;
    }
  };

  const pick = (files: FileList | null | undefined) => {
    const f = files?.[0];
    if (f) void run(f);
  };
  const drop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    pick(e.dataTransfer.files);
  };

  return (
    <Modal title="导入 PowerPoint" onClose={() => { abort.current?.abort(); onClose(); }}>
      {!done && (
        <>
          <div className="option-cards" role="radiogroup" aria-label="导入到哪里">
            {TARGETS.map((t) => (
              <button key={t.id} type="button" role="radio" aria-checked={target === t.id} disabled={busy}
                className={'option-card' + (target === t.id ? ' on' : '')} onClick={() => setTarget(t.id)}>
                <strong>{t.label}</strong>
                <span className="hint">{t.note}</span>
              </button>
            ))}
          </div>
          <div className={'dropzone' + (over ? ' over' : '') + (busy ? ' busy' : '')}
            onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={drop}>
            <Icon name="fileImport" size={28} />
            {busy ? (
              <>
                <strong>正在读取…</strong>
                <div className="progress"><div style={{ width: `${Math.round((progress ?? 0) * 100)}%` }} /><span>{Math.round((progress ?? 0) * 100)}%</span></div>
              </>
            ) : (
              <>
                <strong>把 .pptx 文件拖到这里</strong>
                <button type="button" className="btn" onClick={() => fileRef.current?.click()}>选择文件</button>
              </>
            )}
          </div>
          {error && <p className="warn">{error}</p>}
          <p className="hint">
            支持 PowerPoint 2007 以后的 .pptx（WPS、Keynote 可以另存为 .pptx）。每一页的文字、形状、图片、表格、图表、SmartArt、
            背景、转场和演讲备注都会导入，导入后可以直接改。全部在你的浏览器里完成，不上传任何内容。
          </p>
        </>
      )}

      {done && <ImportResult name={done.name} summary={done.summary} />}

      <div className="modal-foot">
        {busy && <button className="btn ghost" onClick={() => abort.current?.abort()}>取消</button>}
        {done && (
          <>
            <button className="btn ghost" onClick={onClose}>完成</button>
            <button className="btn primary" onClick={() => dialogs.open('stagify')}>
              <Icon name="wand" />发布会化…
            </button>
          </>
        )}
      </div>
      <input ref={fileRef} type="file" hidden accept=".pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation"
        onChange={(e) => { pick(e.target.files); e.target.value = ''; }} />
    </Modal>
  );
}

function ImportResult({ name, summary: s }: { name: string; summary: ImportSummary }) {
  const parts = [
    `${s.objects} 个元素`,
    s.images && `${s.images} 张图片`,
    s.tables && `${s.tables} 个表格`,
    s.charts && `${s.charts} 个图表`,
    s.diagrams && `${s.diagrams} 个 SmartArt`,
    s.notes && `${s.notes} 页备注`,
  ].filter(Boolean);
  return (
    <div className="import-result">
      <p className="import-done"><Icon name="check" size={18} />已导入《{name.replace(/\.[^.]+$/, '')}》{s.slides} 页：{parts.join('、')}。</p>
      {s.approximated.length > 0 && (
        <div className="import-notes">
          <p className="import-notes-title">近似处理</p>
          <ul>{s.approximated.map((a) => <li key={a.reason}>{a.reason} × {a.count}</li>)}</ul>
        </div>
      )}
      {s.skipped.length > 0 && (
        <div className="import-notes">
          <p className="import-notes-title">没有导入</p>
          <ul>{s.skipped.map((a) => <li key={a.reason}>{a.reason} × {a.count}</li>)}</ul>
        </div>
      )}
      <p className="hint">
        导入的页面和 PowerPoint 里一样，元素都可以拖动、改字、换色。想要发布会的画面，点"发布会化"，
        把标题页、要点页、数据页这些换成带镜头和动画的智能页面，每一页可以先对比再决定。
      </p>
    </div>
  );
}
