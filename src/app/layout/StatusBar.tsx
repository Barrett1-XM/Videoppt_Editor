import { EffectCatalog } from '../../core/effects/catalog';
import { indexOfSlide, totalDuration } from '../../core/model/queries';
import { useEditor } from '../state/EditorContext';

/** 底部状态栏：当前位置、总时长、保存状态 */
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
      <span className="spacer" />
      <span>已自动保存到本机浏览器</span>
    </footer>
  );
}
