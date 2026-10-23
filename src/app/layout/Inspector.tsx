import { EffectCatalog } from '../../core/effects/catalog';
import { changeSlideEffect, setSlideDuration, setSlideProp } from '../../core/commands';
import { styledSlide } from '../../core/templates';
import { indexOfSlide } from '../../core/model/queries';
import { useDocument, useEditorStore, useSelectedSlide } from '../state/EditorContext';
import { FieldEditor } from '../fields/FieldEditor';
import { ElementSection } from './ElementSection';
import { CameraSection } from './CameraSection';
import { TransitionSection } from './TransitionSection';
import { PanelSection } from '../ui/PanelSection';

/** 右侧属性面板：换效果、改内容、调整元素布局和入场动画、镜头、转场、时长 */
export function Inspector() {
  const store = useEditorStore();
  const doc = useDocument();
  const slide = useSelectedSlide();
  const styled = styledSlide(doc, slide);
  const meta = EffectCatalog.require(slide.effect);

  const index = indexOfSlide(doc, slide.id);

  return (
    <div className="inspector">
      <div className="panel-head">
        <span className="panel-head-title">第 {index + 1} 页</span>
        <span className="panel-head-meta">{meta.name}</span>
      </div>

      <PanelSection title="效果">
        <div className="effect-grid">
          {EffectCatalog.list().map((e) => (
            <button key={e.type} className={'effect-chip' + (e.type === slide.effect ? ' on' : '')}
              onClick={() => store.dispatch(changeSlideEffect(slide.id, e.type))} title={e.description}>
              {e.name}
            </button>
          ))}
        </div>
        <p className="hint">{meta.description}</p>
      </PanelSection>

      <PanelSection title="内容">
        {meta.fields.map((f) => (
          <FieldEditor key={slide.id + f.key} field={f} value={slide.props[f.key]}
            onChange={(v) => store.dispatch(setSlideProp(slide.id, f.key, v))}
            onCommit={store.sealHistory} />
        ))}
      </PanelSection>

      <ElementSection slide={slide} styled={styled} />
      <CameraSection slide={slide} styled={styled} />
      <TransitionSection slide={slide} styled={styled} first={index === 0} />

      <PanelSection title="时长">
        <label className="field inline" htmlFor="field-duration">
          <input id="field-duration" type="range" min={3} max={15} step={0.5} value={slide.duration}
            onChange={(e) => store.dispatch(setSlideDuration(slide.id, Number(e.target.value)))}
            onPointerUp={store.sealHistory} />
          <span className="num">{slide.duration} 秒</span>
        </label>
        <p className="hint">导出视频时每页播放这么久。放映时每页会停在最后的画面，等你翻页。</p>
      </PanelSection>
    </div>
  );
}
