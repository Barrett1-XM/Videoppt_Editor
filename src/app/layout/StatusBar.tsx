import { EffectCatalog } from '../../core/effects/catalog';
import { aspectInfo } from '../../core/layout/aspect';
import { indexOfSlide, totalDuration } from '../../core/model/queries';
import { useEditor } from '../state/EditorContext';
import { dialogs } from '../state/dialogs';
import { Icon } from '../ui/Icon';
import { sectionOfSlide } from '../../core/sections';
import { isMasterSlideId, pagesUsingMaster } from '../../core/master';
import { useViewPrefs, viewPrefs, ZOOM_MAX, ZOOM_MIN } from '../state/viewPrefs';

/**
 * 底部状态栏：当前位置（第几页、哪一节）、页面类型、总时长、画面比例；右边是保存状态、快捷键一览、
 * 视图切换（普通 / 页面浏览）和画布缩放（滑块、百分比、适应窗口）。
 */
export function StatusBar() {
  const doc = useEditor((s) => s.doc);
  const selectedId = useEditor((s) => s.selectedId);
  const i = indexOfSlide(doc, selectedId);
  const slide = doc.slides[i];
  const section = slide ? sectionOfSlide(doc, slide.id)?.section.name : undefined;
  const prefs = useViewPrefs();
  const normal = prefs.view === 'normal';
  const master = isMasterSlideId(selectedId);
  return (
    <footer className="statusbar">
      {master ? (
        <span className="status-master"><Icon name="master" size={14} />母版视图 · {pagesUsingMaster(doc)} 页在用母版</span>
      ) : (
        <>
          <span>第 {i + 1} / {doc.slides.length} 页</span>
          {section && <span>{section}</span>}
          <span>{slide ? EffectCatalog.get(slide.effect)?.name : ''}{slide?.hidden ? '（隐藏）' : ''}{slide?.hideMaster ? '（不用母版）' : ''}</span>
        </>
      )}
      <span>总时长 {Math.round(totalDuration(doc))} 秒</span>
      <span>画面 {aspectInfo(doc.aspect).id}</span>
      <span className="spacer" />
      <span className="saved"><Icon name="cloudCheck" size={14} />已自动保存到本机浏览器</span>
      <button type="button" className="status-btn" onClick={() => dialogs.open('shortcuts')} title="快捷键一览（?）">
        <Icon name="keyboard" size={14} />快捷键
      </button>
      <span className="status-sep" />
      <div className="status-views" role="radiogroup" aria-label="视图">
        <button type="button" role="radio" aria-checked={normal} className={'status-btn icon' + (normal ? ' on' : '')} title="普通视图" onClick={() => viewPrefs.set({ view: 'normal' })}>
          <Icon name="monitor" size={14} />
        </button>
        <button type="button" role="radio" aria-checked={!normal} className={'status-btn icon' + (!normal ? ' on' : '')} title="页面浏览" onClick={() => viewPrefs.set({ view: 'sorter' })}>
          <Icon name="sorter" size={14} />
        </button>
      </div>
      {normal && (
        <div className="status-zoom">
          <button type="button" className="status-btn icon" title="缩小（Ctrl+-）" aria-label="缩小" onClick={() => viewPrefs.zoomStep(-1)}>−</button>
          <input type="range" className="zoom-slider" aria-label="缩放" min={ZOOM_MIN * 100} max={ZOOM_MAX * 100} step={5} value={Math.round(prefs.zoom * 100)}
            onChange={(e) => viewPrefs.set({ zoom: Number(e.target.value) / 100 })} />
          <button type="button" className="status-btn icon" title="放大（Ctrl+=）" aria-label="放大" onClick={() => viewPrefs.zoomStep(1)}>+</button>
          <span className="zoom-value">{Math.round(prefs.zoom * 100)}%</span>
          <button type="button" className={'status-btn icon' + (prefs.zoom === 1 ? ' on' : '')} title="适应窗口（Ctrl+0）" aria-label="适应窗口" onClick={() => viewPrefs.set({ zoom: 1 })}>
            <Icon name="fitScreen" size={14} />
          </button>
        </div>
      )}
    </footer>
  );
}
