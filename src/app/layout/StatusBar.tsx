import { EffectCatalog } from '../../core/effects/catalog';
import { aspectInfo } from '../../core/layout/aspect';
import { indexOfSlide, totalDuration } from '../../core/model/queries';
import { useEditor } from '../state/EditorContext';
import { dialogs } from '../state/dialogs';
import { Icon } from '../ui/Icon';

/** 底部状态栏：当前位置、页面类型、总时长、画面比例；右边是保存状态和快捷键一览 */
export function StatusBar() {
  const doc = useEditor((s) => s.doc);
  const selectedId = useEditor((s) => s.selectedId);
  const i = indexOfSlide(doc, selectedId);
  const slide = doc.slides[i];
  return (
    <footer className="statusbar">
      <span>第 {i + 1} / {doc.slides.length} 页</span>
      <span>{slide ? EffectCatalog.get(slide.effect)?.name : ''}</span>
      <span>总时长 {Math.round(totalDuration(doc))} 秒</span>
      <span>画面 {aspectInfo(doc.aspect).id}</span>
      <span className="spacer" />
      <span className="saved"><Icon name="cloudCheck" size={14} />已自动保存到本机浏览器</span>
      <button type="button" className="status-btn" onClick={() => dialogs.open('shortcuts')} title="快捷键一览（?）">
        <Icon name="keyboard" size={14} />快捷键
      </button>
    </footer>
  );
}
