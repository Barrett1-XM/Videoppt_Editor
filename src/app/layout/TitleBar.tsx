import { setTitle } from '../../core/commands';
import { useEditor, useEditorStore } from '../state/EditorContext';
import { dialogs } from '../state/dialogs';
import { Icon } from '../ui/Icon';
import { FileMenu } from './FileMenu';
import { PresentButton, type PresentMode } from './PresentButton';

/**
 * 标题栏（窗口最上面一行）：品牌、"文件"菜单、撤销重做；中间是演示标题；右边导出和放映。
 * 编辑用的工具都在下面的功能区（Ribbon）里。
 */
export function TitleBar({ onPresent }: { onPresent: (mode: PresentMode) => void }) {
  const store = useEditorStore();
  const title = useEditor((s) => s.doc.title);
  const canUndo = useEditor((s) => s.canUndo);
  const canRedo = useEditor((s) => s.canRedo);
  const undoLabel = useEditor((s) => s.undoLabel);
  const redoLabel = useEditor((s) => s.redoLabel);

  return (
    <header className="titlebar">
      <div className="titlebar-start">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true"><Icon name="play" size={11} /></span>
          <span className="brand-name">发布会演示</span>
        </div>
        <FileMenu />
        <span className="titlebar-sep" />
        <button className="icon-btn sm" disabled={!canUndo} onClick={store.undo} aria-label="撤销"
          title={`撤销${undoLabel ? '：' + undoLabel : ''}（Ctrl+Z）`}>
          <Icon name="undo" />
        </button>
        <button className="icon-btn sm" disabled={!canRedo} onClick={store.redo} aria-label="重做"
          title={`重做${redoLabel ? '：' + redoLabel : ''}（Ctrl+Shift+Z）`}>
          <Icon name="redo" />
        </button>
      </div>

      <div className="titlebar-center">
        <input id="doc-title" className="deck-title" value={title} aria-label="演示标题" placeholder="未命名演示" size={Math.max(6, title.length + 2)}
          onChange={(e) => store.dispatch(setTitle(e.target.value))} onBlur={store.sealHistory} />
      </div>

      <div className="titlebar-end">
        <button className="btn small" onClick={() => dialogs.open('export')} title="导出 PDF、PowerPoint、视频或离线放映文件">
          <Icon name="download" size={14} />导出
        </button>
        <PresentButton onPresent={onPresent} />
      </div>
    </header>
  );
}
