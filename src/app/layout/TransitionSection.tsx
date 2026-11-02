import type { Slide, TransitionSpec } from '../../core/model/types';
import { setSlideTransition } from '../../core/commands';
import { TRANSITIONS, TRANSITION_MAX, TRANSITION_MIN, resolveTransition } from '../../core/transitions';
import { MOTION_LEVELS, levelOverridesTransition, transitionForLevel } from '../../core/motion';
import { useEditor, useEditorStore } from '../state/EditorContext';
import { previewBus } from '../state/previewBus';
import { PanelSection } from '../ui/PanelSection';

/**
 * 属性面板里的"转场"：从上一页进入这一页的方式和时长。画布预览会从转场开始播。
 * 第一页前面没有页面，只有"黑场"的淡入有意义。
 */
export function TransitionSection({ slide, styled, first }: { slide: Slide; styled: Slide; first: boolean }) {
  const store = useEditorStore();
  const tr = resolveTransition(styled.transition);
  const fromTemplate = !slide.transition && !!styled.transition;
  const level = useEditor((s) => s.doc.theme.motion);
  const overridden = !first && levelOverridesTransition(styled.transition, level);
  const actual = resolveTransition(transitionForLevel(styled.transition, level));

  const set = (next: TransitionSpec | undefined, replay = true) => {
    store.dispatch(setSlideTransition(slide.id, next));
    if (replay) {
      store.sealHistory();
      previewBus.replay();
    }
  };

  return (
    <PanelSection title="转场" badge={fromTemplate && '模板默认'}>
      <div className="chip-grid three">
        {TRANSITIONS.map((t) => (
          <button key={t.id} className={'chip' + (tr.preset === t.id ? ' on' : '')} disabled={first && t.id !== 'black'}
            onClick={() => set({ preset: t.id })}>
            {t.label}
          </button>
        ))}
      </div>
      <label className="field inline" htmlFor="transition-duration">
        <span className="label">时长</span>
        <input id="transition-duration" type="range" min={TRANSITION_MIN} max={TRANSITION_MAX} step={0.1} value={tr.duration}
          onChange={(e) => set({ preset: tr.preset, duration: Number(e.target.value) }, false)}
          onPointerUp={() => { store.sealHistory(); previewBus.replay(); }} />
        <span className="num">{tr.duration.toFixed(1)} 秒</span>
      </label>
      {overridden && (
        <p className="hint note">
          动效强度是"{MOTION_LEVELS.find((l) => l.id === level)?.label}"，播放时用{TRANSITIONS.find((t) => t.id === actual.preset)?.label}（{actual.duration.toFixed(1)} 秒）。
          在工具栏"风格"里调动效强度。
        </p>
      )}
      <p className="hint">
        {first ? '第一页从黑场淡入；从第二页起可以选其他转场。' : '从上一页进入这一页的方式。'}
        {slide.transition && <> <button className="link" onClick={() => set(undefined)}>恢复默认</button></>}
      </p>
    </PanelSection>
  );
}
