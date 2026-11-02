import { EffectCatalog } from '../../core/effects/catalog';
import {
  addListItem, changeSlideEffect, moveListItem, removeListItem, setListItemProp, setSlideDuration, setSlideLook, setSlideProp, setSlideVariant,
} from '../../core/commands';
import { fieldsFor, isListField, listItems } from '../../core/effects/types';
import { LOOKS } from '../../core/looks';
import { styledSlide } from '../../core/templates';
import { indexOfSlide } from '../../core/model/queries';
import { useDocument, useEditor, useEditorStore, useSelectedSlide } from '../state/EditorContext';
import { selectedObjects } from '../../core/objects';
import { FieldEditor } from '../fields/FieldEditor';
import { ListFieldEditor } from '../fields/ListFieldEditor';
import { VariantPicker } from './VariantPicker';
import { ElementSection } from './ElementSection';
import { LayerSection } from './LayerSection';
import { ObjectInspector } from './objects/ObjectInspector';
import { CameraSection } from './CameraSection';
import { TransitionSection } from './TransitionSection';
import { BackgroundSection } from './BackgroundSection';
import { FooterSection } from './FooterSection';
import { PanelSection } from '../ui/PanelSection';

/**
 * 右侧属性面板。选中了自由元素时是格式面板（ObjectInspector）；否则是页面设置：
 * 换页面类型和版式、改内容、本页风格、背景、选中的效果元素、图层、镜头、转场、时长。
 */
export function Inspector() {
  const store = useEditorStore();
  const doc = useDocument();
  const slide = useSelectedSlide();
  const styled = styledSlide(doc, slide);
  const meta = EffectCatalog.require(slide.effect);
  const hasObjects = useEditor((s) => selectedObjects(slide, s.selection).length > 0);

  const index = indexOfSlide(doc, slide.id);

  if (hasObjects) return <ObjectInspector slide={slide} styled={styled} />;

  return (
    <div className="inspector">
      <div className="panel-head">
        <span className="panel-head-title">第 {index + 1} 页</span>
        <span className="panel-head-meta">{meta.name}</span>
      </div>

      <ElementSection slide={slide} styled={styled} />

      <PanelSection title="页面类型">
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

      {meta.variants.length > 1 && (
        <PanelSection title="版式">
          <VariantPicker meta={meta} value={slide.variant} onPick={(v) => store.dispatch(setSlideVariant(slide.id, v))} />
        </PanelSection>
      )}

      <PanelSection title="内容">
        {fieldsFor(meta, slide.variant).map((f) => isListField(f) ? (
          <ListFieldEditor key={slide.id + f.key} field={f} items={listItems(slide.props, f.key)}
            onAdd={() => store.dispatch(addListItem(slide.id, f.key))}
            onRemove={(i) => store.dispatch(removeListItem(slide.id, f.key, i))}
            onMove={(from, to) => store.dispatch(moveListItem(slide.id, f.key, from, to))}
            onChange={(i, k, v) => store.dispatch(setListItemProp(slide.id, f.key, i, k, v))}
            onCommit={store.sealHistory} />
        ) : (
          <FieldEditor key={slide.id + f.key} field={f} value={slide.props[f.key]}
            onChange={(v) => store.dispatch(setSlideProp(slide.id, f.key, v))}
            onCommit={store.sealHistory} />
        ))}
      </PanelSection>

      <PanelSection title="本页风格">
        <div className="chip-grid three" role="radiogroup" aria-label="本页风格">
          <button type="button" role="radio" aria-checked={!slide.look} className={'chip' + (!slide.look ? ' on' : '')}
            onClick={() => store.dispatch(setSlideLook(slide.id, undefined))}>
            跟随整份
          </button>
          {LOOKS.map((l) => (
            <button key={l.id} type="button" role="radio" aria-checked={slide.look === l.id} className={'chip look-chip' + (slide.look === l.id ? ' on' : '')}
              title={l.description} onClick={() => store.dispatch(setSlideLook(slide.id, l.id))}>
              <span className="look-dot" style={{ background: `linear-gradient(${l.background.top}, ${l.background.bottom})` }} />
              {l.label}
            </button>
          ))}
        </div>
        <p className="hint">某一页想换个气氛（比如章节页用深色、其余用浅色）时，单独给这一页选一个风格。</p>
      </PanelSection>

      <BackgroundSection slide={slide} />
      <LayerSection slide={slide} />
      <CameraSection slide={slide} styled={styled} />
      <TransitionSection slide={slide} styled={styled} first={index === 0} />
      <FooterSection slide={slide} first={index === 0} />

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
