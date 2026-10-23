import type { Slide } from '../../core/model/types';
import { EffectCatalog } from '../../core/effects/catalog';
import { resetElementLayout, resetSlideLayout, setElementHidden, setElementLayout } from '../../core/commands';
import { SCALE_MAX, SCALE_MIN, resolveLayout } from '../../core/layout';
import { useEditor, useEditorStore } from '../state/EditorContext';
import { NumberInput } from '../ui/NumberInput';
import { ElementMotionPanel } from './ElementMotionPanel';
import { Icon } from '../ui/Icon';
import { PanelSection } from '../ui/PanelSection';

/**
 * 属性面板里的"元素"部分：列出这一页可调整的元素，可以选中、显示/隐藏，
 * 对选中的元素精确调整位置和大小、换入场动画，或者恢复默认。
 */
export function ElementSection({ slide, styled }: { slide: Slide; styled: Slide }) {
  const store = useEditorStore();
  const selected = useEditor((s) => s.selectedElement);
  const meta = EffectCatalog.require(slide.effect);
  const current = meta.elements.find((e) => e.key === selected);
  const layout = current ? resolveLayout(slide.elements?.[current.key]) : undefined;
  const patch = (p: Parameters<typeof setElementLayout>[2]) => current && store.dispatch(setElementLayout(slide.id, current.key, p));

  return (
    <PanelSection title="元素">
      <ul className="element-list">
        {meta.elements.map((e) => {
          const l = resolveLayout(slide.elements?.[e.key]);
          const adjusted = !!slide.elements?.[e.key];
          return (
            <li key={e.key} className={(e.key === selected ? 'on' : '') + (l.hidden ? ' hidden' : '')}>
              <button className="element-name" onClick={() => store.selectElement(e.key === selected ? null : e.key)}>
                {e.label}{adjusted && <span className="dot" title="已调整" />}
              </button>
              <button className="icon-btn sm" title={l.hidden ? '显示' : '隐藏'} aria-label={l.hidden ? `显示${e.label}` : `隐藏${e.label}`}
                onClick={() => store.dispatch(setElementHidden(slide.id, e.key, !l.hidden))}>
                <Icon name={l.hidden ? 'eyeOff' : 'eye'} size={15} />
              </button>
            </li>
          );
        })}
      </ul>

      {current && layout && (
        <div className="element-detail">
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
          <button className="btn small ghost" disabled={!slide.elements?.[current.key]}
            onClick={() => store.dispatch(resetElementLayout(slide.id, current.key))}>
            <Icon name="reset" size={13} />恢复默认位置
          </button>
          <ElementMotionPanel slide={slide} styled={styled} element={current} />
        </div>
      )}

      <p className="hint">
        在画面上点选元素即可拖动，拖四角缩放。
        {slide.elements && (
          <> <button className="link" onClick={() => store.dispatch(resetSlideLayout(slide.id))}>恢复本页全部布局</button></>
        )}
      </p>
    </PanelSection>
  );
}
