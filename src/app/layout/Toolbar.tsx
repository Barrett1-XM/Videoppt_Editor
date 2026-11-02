import { setTitle } from '../../core/commands';
import { useEditor, useEditorStore } from '../state/EditorContext';
import { Icon } from '../ui/Icon';
import { FileMenu } from './FileMenu';
import { StyleMenu } from './StyleMenu';
import { InsertMenu } from '../insert/InsertMenu';
import { PresentButton, type PresentMode } from './PresentButton';

/** 顶部工具栏：品牌和标题、撤销重做、插入、模板与内容工具、导出和放映 */
export function Toolbar({ onTemplates, onGenerate, onMusic, onExport, onPresent }: {
  onTemplates: () => void; onGenerate: () => void; onMusic: () => void; onExport: () => void; onPresent: (mode: PresentMode) => void;
}) {
  const store = useEditorStore();
  const title = useEditor((s) => s.doc.title);
  const canUndo = useEditor((s) => s.canUndo);
  const canRedo = useEditor((s) => s.canRedo);
  const undoLabel = useEditor((s) => s.undoLabel);
  const redoLabel = useEditor((s) => s.redoLabel);
  const hasMusic = useEditor((s) => !!s.doc.music);

  return (
    <header className="topbar">
      <div className="topbar-start">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true"><Icon name="play" size={12} /></span>
          <span className="brand-name">发布会演示</span>
        </div>
        <span className="topbar-divider" />
        <input id="doc-title" className="deck-title" value={title} aria-label="演示标题" placeholder="未命名演示"
          onChange={(e) => store.dispatch(setTitle(e.target.value))} onBlur={store.sealHistory} />
        <div className="btn-group">
          <button className="icon-btn" disabled={!canUndo} onClick={store.undo} aria-label="撤销"
            title={`撤销${undoLabel ? '：' + undoLabel : ''}（Ctrl+Z）`}>
            <Icon name="undo" />
          </button>
          <button className="icon-btn" disabled={!canRedo} onClick={store.redo} aria-label="重做"
            title={`重做${redoLabel ? '：' + redoLabel : ''}（Ctrl+Shift+Z）`}>
            <Icon name="redo" />
          </button>
        </div>
      </div>

      <nav className="topbar-tools" aria-label="工具">
        <InsertMenu />
        <button className="btn ghost" onClick={onTemplates}><Icon name="templates" />模板</button>
        <button className="btn ghost" onClick={onGenerate} title="写一句话，AI 生成整套演示"><Icon name="sparkles" />AI 生成</button>
        <button className={'btn ghost' + (hasMusic ? ' active' : '')} onClick={onMusic} title="背景音乐">
          <Icon name="music" />音乐{hasMusic && <span className="dot" aria-label="已设置" />}
        </button>
        <StyleMenu />
        <FileMenu />
      </nav>

      <div className="topbar-end">
        <button className="btn" onClick={onExport}><Icon name="download" />导出</button>
        <PresentButton onPresent={onPresent} />
      </div>
    </header>
  );
}
