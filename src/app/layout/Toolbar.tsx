import { setAccent, setPace, setTitle } from '../../core/commands';
import { PACE_MAX, PACE_MIN, resolvePace } from '../../core/motion';
import { useEditor, useEditorStore } from '../state/EditorContext';
import { FileMenu } from './FileMenu';

const ACCENTS = ['#3d8bff', '#8b5cf6', '#ff5a36', '#18c29c', '#f5b400', '#e6e8ee'];

/** 顶部工具栏 */
export function Toolbar({ onTemplates, onOutline, onMusic, onExport, onPresent }: {
  onTemplates: () => void; onOutline: () => void; onMusic: () => void; onExport: () => void; onPresent: () => void;
}) {
  const store = useEditorStore();
  const title = useEditor((s) => s.doc.title);
  const accent = useEditor((s) => s.doc.theme.accent);
  const pace = useEditor((s) => resolvePace(s.doc.theme.pace));
  const canUndo = useEditor((s) => s.canUndo);
  const canRedo = useEditor((s) => s.canRedo);
  const undoLabel = useEditor((s) => s.undoLabel);
  const redoLabel = useEditor((s) => s.redoLabel);
  const hasMusic = useEditor((s) => !!s.doc.music);

  return (
    <header className="topbar">
      <div className="brand">◆ 发布会演示</div>
      <input id="doc-title" className="deck-title" value={title} aria-label="演示标题"
        onChange={(e) => store.dispatch(setTitle(e.target.value))} onBlur={store.sealHistory} />
      <div className="history-btns">
        <button className="icon" disabled={!canUndo} onClick={store.undo} title={`撤销${undoLabel ? '：' + undoLabel : ''}（Ctrl+Z）`}>↶</button>
        <button className="icon" disabled={!canRedo} onClick={store.redo} title={`重做${redoLabel ? '：' + redoLabel : ''}（Ctrl+Shift+Z）`}>↷</button>
      </div>
      <div className="accents" title="主题色">
        {ACCENTS.map((c) => (
          <button key={c} className={'swatch' + (accent === c ? ' on' : '')} style={{ background: c }}
            onClick={() => { store.dispatch(setAccent(c)); store.sealHistory(); }} aria-label={`主题色 ${c}`} />
        ))}
        <label className="swatch custom" title="自定义颜色">
          <input type="color" value={accent} onChange={(e) => store.dispatch(setAccent(e.target.value))} onBlur={store.sealHistory} />
        </label>
      </div>
      <label className="pace" title="整体节奏：所有动画一起变快或变慢" htmlFor="deck-pace">
        <span>沉稳</span>
        <input id="deck-pace" type="range" min={PACE_MIN} max={PACE_MAX} step={0.05} value={pace}
          onChange={(e) => store.dispatch(setPace(Number(e.target.value)))} onPointerUp={store.sealHistory} />
        <span>动感</span>
      </label>
      <div className="spacer" />
      <button className="btn ghost" onClick={onTemplates}>▦ 模板</button>
      <button className="btn ghost" onClick={onOutline}>✦ 从大纲一键生成</button>
      <button className={'btn ghost' + (hasMusic ? ' on' : '')} onClick={onMusic} title="背景音乐">♪ 音乐</button>
      <FileMenu />
      <button className="btn" onClick={onExport}>导出视频</button>
      <button className="btn primary" onClick={onPresent} title="F5">▶ 放映</button>
    </header>
  );
}
