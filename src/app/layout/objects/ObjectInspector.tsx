import type { Slide } from '../../../core/model/types';
import { objectLabel, selectedObjects, slideItems } from '../../../core/objects';
import { useEditor, useEditorStore } from '../../state/EditorContext';
import { showsText, textTargets } from '../../actions/textFormat';
import { deleteSelection, duplicateSelection } from '../../actions/objects';
import { Icon } from '../../ui/Icon';
import { TEXT_TOOLS_ATTR } from '../../state/richEditing';
import { Tabs, useStoredTab } from '../../ui/Tabs';
import { ItemMotionPanel } from '../ItemMotionPanel';
import { LayerSection } from '../LayerSection';
import { TextFormatSection } from './TextFormatSection';
import { AppearanceSection } from './AppearanceSection';
import { GeometrySection } from './GeometrySection';
import { ArrangeSection } from './ArrangeSection';
import { TableSection } from './TableSection';
import { ChartSection } from './ChartSection';
import { DiagramSection } from './DiagramSection';
import { ImageAdjustSection, ShapeEffectsSection, TextEffectSection } from './EffectsSection';
import { ModelSection, VideoSection } from './MediaSection';
import { ItemBuilds } from '../builds/ItemBuilds';
import { BuildsSection } from '../builds/BuildsSection';
import { StepByStepObjects } from '../builds/StepByStepObjects';
import { isMasterSlideId } from '../../../core/master';

const OBJECT_TABS = [
  { id: 'format', label: '格式' },
  { id: 'motion', label: '动画' },
  { id: 'layers', label: '图层' },
] as const;
type ObjectTab = (typeof OBJECT_TABS)[number]['id'];
const OBJECT_TAB_IDS = OBJECT_TABS.map((t) => t.id);

/**
 * 选中了自由元素时的属性面板，分三个标签：
 * 格式（表格、图表或图示、视频、3D 模型、文字、文字特效、外观、形状效果、图片调色、位置和大小、排列）| 动画（入场动画、点击动画、整页的动画窗格）| 图层。
 * 选中多个时，改动应用到全部，显示的是第一个的值；位置大小、入场动画只在选中一个时显示，
 * 选中多个时动画标签里可以让它们按顺序逐个点出。
 */
export function ObjectInspector({ slide, styled }: { slide: Slide; styled: Slide }) {
  const store = useEditorStore();
  const selection = useEditor((s) => s.selection);
  const objects = selectedObjects(slide, selection);
  const first = objects[objects.length - 1]; // 最上层的那个
  const single = objects.length === 1 && selection.length === 1 ? first : undefined;
  const texts = textTargets(slide, selection).filter(showsText);
  const item = single && slideItems(slide).find((i) => i.ref === selection[0]);
  const [stored, setTab] = useStoredTab<ObjectTab>('object', OBJECT_TAB_IDS, 'format');
  // 母版元素没有动画（每一页上都是静止的底图），母版视图里不显示动画标签
  const master = isMasterSlideId(slide.id);
  const tabs = master ? OBJECT_TABS.filter((t) => t.id !== 'motion') : OBJECT_TABS;
  const tab = master && stored === 'motion' ? 'format' : stored;

  return (
    <div className="inspector" {...{ [TEXT_TOOLS_ATTR]: '' }}>
      <div className="inspector-top">
        <div className="panel-head">
          <span className="panel-head-title">{single ? objectLabel(single) : `已选中 ${selection.length} 个`}</span>
          <span className="panel-head-actions">
            <button className="icon-btn sm" title="创建副本（Ctrl+D）" aria-label="创建副本" onClick={() => duplicateSelection(store)}><Icon name="duplicate" size={15} /></button>
            <button className="icon-btn sm" title="删除（Delete）" aria-label="删除" onClick={() => deleteSelection(store)}><Icon name="trash" size={15} /></button>
            <button className="btn small ghost" onClick={() => store.setSelection([])} title="取消选择（Esc），回到页面设置">页面设置</button>
          </span>
        </div>
        <Tabs className="inspector-tabs" label="元素设置" tabs={tabs} value={tab} onChange={setTab} />
      </div>

      {tab === 'format' && (
        <>
          {single?.kind === 'table' && !single.locked && <TableSection slide={slide} table={single} />}
          {single?.kind === 'chart' && !single.locked && <ChartSection slide={slide} chart={single} />}
          {single?.kind === 'diagram' && !single.locked && <DiagramSection slide={slide} diagram={single} />}
          {single?.kind === 'video' && <VideoSection slide={slide} object={single} />}
          {single?.kind === 'model' && <ModelSection object={single} />}
          {texts.length > 0 && <TextFormatSection slide={slide} targets={texts} />}
          {first.kind === 'text' && <TextEffectSection slide={slide} object={first} />}
          <AppearanceSection slide={slide} object={first} />
          {first.kind === 'shape' && <ShapeEffectsSection slide={slide} object={first} />}
          {first.kind === 'image' && <ImageAdjustSection object={first} />}
          {single && <GeometrySection slide={slide} object={single} />}
          <ArrangeSection slide={slide} selection={selection} />
          {single?.kind === 'shape' && !single.text && <p className="hint inspector-hint">双击形状可以在里面打字。</p>}
        </>
      )}

      {tab === 'motion' && (
        <>
          {item ? (
            <section className="panel-section">
              <ItemMotionPanel slide={slide} styled={styled} item={item} />
              <ItemBuilds slide={slide} itemRef={item.ref} />
            </section>
          ) : (
            <StepByStepObjects slide={slide} selection={selection} />
          )}
          <BuildsSection slide={slide} />
        </>
      )}

      {tab === 'layers' && <LayerSection slide={slide} />}
    </div>
  );
}
