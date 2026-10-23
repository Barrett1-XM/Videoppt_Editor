import type { ElementDef } from '../../core/effects/types';
import type { EnterMotion, Slide } from '../../core/model/types';
import { setElementMotion } from '../../core/commands';
import {
  EASINGS, ENTER_PRESETS, ENTER_DELAY_MAX, ENTER_DURATION_MAX, ENTER_DURATION_MIN, findEnterPreset, resolveMotion,
} from '../../core/motion';
import { useEditorStore } from '../state/EditorContext';
import { previewBus } from '../state/previewBus';
import { NumberInput } from '../ui/NumberInput';

/**
 * 选中元素的"入场动画"：原版（效果自带）或 15 种预设之一，再选曲线、延迟和时长。
 * 每次换预设或曲线，画布都会从头播一遍，马上看到效果。
 */
export function ElementMotionPanel({ slide, element }: { slide: Slide; element: ElementDef }) {
  const store = useEditorStore();
  const raw = slide.motions?.[element.key];
  const motion = raw ? resolveMotion(raw, element.enterAt) : undefined;

  const set = (patch: Partial<EnterMotion> | null, replay = true) => {
    store.dispatch(setElementMotion(slide.id, element.key, patch));
    if (replay) {
      store.sealHistory();
      previewBus.replay();
    }
  };

  const pickPreset = (id: string) => {
    // 第一次选预设时带上它推荐的曲线；之后换预设保留用户选的曲线和时间
    set(raw ? { preset: id } : { preset: id, easing: findEnterPreset(id)?.easing });
  };

  return (
    <div className="motion-panel">
      <div className="sub-title">入场动画</div>
      <div className="chip-grid">
        <button className={'chip' + (!motion ? ' on' : '')} onClick={() => set(null)} title="使用这个效果自带的入场动画">原版</button>
        {ENTER_PRESETS.map((p) => (
          <button key={p.id} className={'chip' + (motion?.preset === p.id ? ' on' : '')} onClick={() => pickPreset(p.id)}>
            {p.label}
          </button>
        ))}
      </div>

      {motion && (
        <>
          <div className="sub-title">曲线</div>
          <div className="chip-grid three">
            {EASINGS.map((e) => (
              <button key={e.id} className={'chip' + (motion.easing === e.id ? ' on' : '')} onClick={() => set({ easing: e.id })}>
                {e.label}
              </button>
            ))}
          </div>
          <div className="row">
            <label className="field compact" htmlFor="motion-delay">
              <span>开始（秒）</span>
              <NumberInput id="motion-delay" step={0.1} value={motion.delay}
                onChange={(delay) => set({ delay: Math.min(ENTER_DELAY_MAX, Math.max(0, delay)) }, false)}
                onCommit={() => { store.sealHistory(); previewBus.replay(); }} />
            </label>
            <label className="field compact" htmlFor="motion-duration">
              <span>时长（秒）</span>
              <NumberInput id="motion-duration" step={0.1} value={motion.duration}
                onChange={(duration) => set({ duration: Math.min(ENTER_DURATION_MAX, Math.max(ENTER_DURATION_MIN, duration)) }, false)}
                onCommit={() => { store.sealHistory(); previewBus.replay(); }} />
            </label>
          </div>
        </>
      )}
    </div>
  );
}
