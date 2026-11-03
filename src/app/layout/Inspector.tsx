import type { Slide } from '../../core/model/types';
import { EffectCatalog } from '../../core/effects/catalog';
import {
  addListItem, moveListItem, removeListItem, resetSlideLayout, setListItemProp, setSlideDuration, setSlideLook, setSlideProp, setSlideVariant,
} from '../../core/commands';
import { fieldsFor, isListField, listItems } from '../../core/effects/types';
import { LOOKS } from '../../core/looks';
import { styledSlide } from '../../core/templates';
import { indexOfSlide } from '../../core/model/queries';
import { selectedObjects } from '../../core/objects';
import { useDocument, useEditor, useEditorStore, useSelectedSlide } from '../state/EditorContext';
import { FieldEditor } from '../fields/FieldEditor';
import { ListFieldEditor } from '../fields/ListFieldEditor';
import { PanelSection } from '../ui/PanelSection';
import { Tabs, useStoredTab } from '../ui/Tabs';
import { VariantPicker } from './VariantPicker';
import { ElementSection, useSelectedElement } from './ElementSection';
import { ItemMotionPanel } from './ItemMotionPanel';
import { LayerSection } from './LayerSection';
import { ObjectInspector } from './objects/ObjectInspector';
import { PageTypeSection } from './PageTypeSection';
import { CameraSection } from './CameraSection';
import { TransitionSection } from './TransitionSection';
import { BackgroundSection } from './BackgroundSection';
import { FooterSection } from './FooterSection';
import { MasterInspector, PageMasterSection } from './MasterInspector';
import { isMasterSlideId } from '../../core/master';
import { BuildsSection } from './builds/BuildsSection';
import { ItemBuilds } from './builds/ItemBuilds';

const PAGE_TABS = [
  { id: 'design', label: '设计' },
  { id: 'motion', label: '动画' },
  { id: 'layers', label: '图层' },
] as const;
type PageTab = (typeof PAGE_TABS)[number]['id'];
const PAGE_TAB_IDS = PAGE_TABS.map((t) => t.id);

/**
 * 右侧属性面板。选中了自由元素时是格式面板（ObjectInspector）；否则是这一页的设置，分三个标签：
 * 设计（页面类型、版式、内容、本页风格、背景、页码页脚、母版）| 动画（点击动画、转场、镜头、时长）| 图层。
 * 选中了效果元素（标题、卡片……）时，设计的最上面是它的位置大小，动画的最上面是它的入场动画和点击动画。
 */
export function Inspector() {
  const doc = useDocument();
  const slide = useSelectedSlide();
  const styled = styledSlide(doc, slide);
  const hasObjects = useEditor((s) => selectedObjects(slide, s.selection).length > 0);
  const [tab, setTab] = useStoredTab<PageTab>('page', PAGE_TAB_IDS, 'design');
  const element = useSelectedElement(slide);
  const index = indexOfSlide(doc, slide.id);

  if (hasObjects) return <ObjectInspector slide={slide} styled={styled} />;
  if (isMasterSlideId(slide.id)) return <MasterInspector />;

  return (
    <div className="inspector">
      <div className="inspector-top">
        <div className="panel-head">
          <span className="panel-head-title">第 {index + 1} 页</span>
          <span className="panel-head-meta">{element ? element.label : EffectCatalog.require(slide.effect).name}</span>
        </div>
        <Tabs className="inspector-tabs" label="页面设置" tabs={PAGE_TABS} value={tab} onChange={setTab} />
      </div>

      {tab === 'design' && (
        <>
          {element && <ElementSection slide={slide} item={element} />}
          <PageTypeSection slide={slide} />
          <PageContent slide={slide} />
          <PageLook slide={slide} />
          <BackgroundSection slide={slide} />
          <FooterSection slide={slide} first={index === 0} />
          <PageMasterSection slideId={slide.id} hideMaster={slide.hideMaster} />
        </>
      )}

      {tab === 'motion' && (
        <>
          {element && (
            <PanelSection title={element.label} badge="选中的元素">
              <ItemMotionPanel slide={slide} styled={styled} item={element} />
              <ItemBuilds slide={slide} itemRef={element.ref} />
            </PanelSection>
          )}
          <BuildsSection slide={slide} />
          <TransitionSection slide={slide} styled={styled} first={index === 0} />
          <CameraSection slide={slide} styled={styled} />
          <DurationSection slide={slide} />
        </>
      )}

      {tab === 'layers' && <PageLayers slide={slide} />}
    </div>
  );
}

/** 版式 + 内容字段（普通字段和列表字段） */
function PageContent({ slide }: { slide: Slide }) {
  const store = useEditorStore();
  const meta = EffectCatalog.require(slide.effect);
  return (
    <>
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
    </>
  );
}

/** 本页风格：跟随整份，或者单独给这一页换一个风格 */
function PageLook({ slide }: { slide: Slide }) {
  const store = useEditorStore();
  return (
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
  );
}

function DurationSection({ slide }: { slide: Slide }) {
  const store = useEditorStore();
  return (
    <PanelSection title="时长">
      <label className="field inline" htmlFor="field-duration">
        <input id="field-duration" type="range" min={3} max={15} step={0.5} value={slide.duration}
          onChange={(e) => store.dispatch(setSlideDuration(slide.id, Number(e.target.value)))}
          onPointerUp={store.sealHistory} />
        <span className="num">{slide.duration} 秒</span>
      </label>
      <p className="hint">导出视频时每页播放这么久。放映时每页会停在最后的画面，等你翻页。</p>
    </PanelSection>
  );
}

/** 图层标签：图层列表，以及把挪动过的效果元素一次恢复原位 */
function PageLayers({ slide }: { slide: Slide }) {
  const store = useEditorStore();
  return (
    <>
      <LayerSection slide={slide} />
      {slide.elements && (
        <p className="hint inspector-hint">
          <button className="link" onClick={() => store.dispatch(resetSlideLayout(slide.id))}>恢复本页效果元素的默认布局</button>
        </p>
      )}
    </>
  );
}
