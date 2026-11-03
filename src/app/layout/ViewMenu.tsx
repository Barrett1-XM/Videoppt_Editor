import { clearGuides } from '../../core/commands';
import { GRID_SIZES } from '../../core/layout';
import { useEditor, useEditorStore } from '../state/EditorContext';
import { useViewPrefs, viewPrefs } from '../state/viewPrefs';
import { Popover } from '../ui/Popover';
import { ToolFace } from '../ui/ToolButton';

/**
 * 功能区的"网格和参考线"面板：显示网格、网格间距、吸附到网格；显示参考线、清除参考线。
 * 这些只是查看设置（记在本机），参考线本身在文档里。
 */
export function ViewMenu() {
  const store = useEditorStore();
  const prefs = useViewPrefs();
  const guides = useEditor((s) => s.doc.guides?.length ?? 0);
  return (
    <Popover label="网格和参考线" align="start" triggerClass={'tool' + (prefs.grid ? ' on' : '')} trigger={<ToolFace icon="gridLines" label="网格" menu />}>
      <div className="view-menu">
        <label className="check"><input type="checkbox" checked={prefs.grid} onChange={() => viewPrefs.toggle('grid')} />显示网格<kbd>Shift+F9</kbd></label>
        <label className="field inline">
          <span className="label">间距</span>
          <select value={prefs.gridSize} onChange={(e) => viewPrefs.set({ gridSize: Number(e.target.value) })}>
            {GRID_SIZES.map((g) => <option key={g} value={g}>{g} 像素</option>)}
          </select>
        </label>
        <label className="check"><input type="checkbox" checked={prefs.snapGrid} disabled={!prefs.grid} onChange={() => viewPrefs.toggle('snapGrid')} />拖动时对齐网格</label>
        <hr />
        <label className="check"><input type="checkbox" checked={prefs.guides} onChange={() => viewPrefs.toggle('guides')} />显示参考线<kbd>Alt+F9</kbd></label>
        <p className="hint">打开标尺，从标尺往画面上拖就能拖出参考线；拖出画面或双击删掉。拖动元素时会吸附到参考线上。</p>
        <button className="btn small ghost" disabled={!guides} onClick={() => store.dispatch(clearGuides())}>清除全部参考线（{guides} 条）</button>
      </div>
    </Popover>
  );
}
