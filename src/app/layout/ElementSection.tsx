import type { Slide } from '../../core/model/types';
import { resetElementLayout, resetSlideLayout, setElementLayout } from '../../core/commands';
import { SCALE_MAX, SCALE_MIN, resolveLayout } from '../../core/layout';
import { slideItems } from '../../core/objects';
import { useEditor, useEditorStore } from '../state/EditorContext';
import { NumberInput } from '../ui/NumberInput';
import { ItemMotionPanel } from './ItemMotionPanel';
import { Icon } from '../ui/Icon';
import { PanelSection } from '../ui/PanelSection';

/**
 * 选中了一个效果元素（标题、卡片……）时：精确调整位置和大小、换入场动画，或者恢复默认。
 * 效果元素是页面类型画出来的，所以只能挪动、缩放、隐藏，格式跟着页面风格走。
 */
export function ElementSection({ slide, styled }: { slide: Slide; styled: Slide }) {
  const store = useEditorStore();
  const selection = useEditor((s) => s.selection);
  const item = selection.length === 1 ? slideItems(slide).find((i) => i.ref === selection[0] && i.kind === 'element') : undefined;

  if (!item) {
    return slide.elements ? (
      <p className="hint inspector-hint">
        <button className="link" onClick={() => store.dispatch(resetSlideLayout(slide.id))}>恢复本页效果元素的默认布局</button>
      </p>
    ) : null;
  }

  const layout = resolveLayout(slide.elements?.[item.ref]);
  const patch = (p: Parameters<typeof setElementLayout>[2]) => store.dispatch(setElementLayout(slide.id, item.ref, p));

  return (
    <PanelSection title={item.label}>
      <div className="row">
        <label className="field compact" htmlFor="el-dx">
          <span>左右</span>
          <NumberInput id="el-dx" step={0.1} value={layout.dx} onChange={(dx) => patch({ dx })} onCommit={store.sealHistory} />
        </label>
        <label className="field compact" htmlFor="el-dy">
          <span>上下</span>
          <NumberInput id="el-dy" step={0.1} value={layout.dy} onChange={(dy) => patch({ dy })} onCommit={store.sealHistory} />
        </label>
      </div>
      <label className="field inline" htmlFor="el-scale">
        <span>大小</span>
        <input id="el-scale" type="range" min={SCALE_MIN} max={SCALE_MAX} step={0.01} value={layout.scale}
          onChange={(e) => patch({ scale: Number(e.target.value) })} onPointerUp={store.sealHistory} />
        <span className="num">{Math.round(layout.scale * 100)}%</span>
      </label>
      <button className="btn small ghost" disabled={!slide.elements?.[item.ref]}
        onClick={() => store.dispatch(resetElementLayout(slide.id, item.ref))}>
        <Icon name="reset" size={13} />恢复默认位置
      </button>
      <ItemMotionPanel slide={slide} styled={styled} item={item} />
      <p className="hint">文字内容在上面的"内容"里改；格式跟着页面风格走。</p>
    </PanelSection>
  );
}
