import type { BezierCurve, EnterMotion, Slide } from '../../core/model/types';
import { setItemMotion } from '../../core/commands';
import type { SlideItem } from '../../core/objects';
import {
  EASINGS, ENTER_PRESETS, ENTER_DELAY_MAX, ENTER_DURATION_MAX, ENTER_DURATION_MIN, findEnterPreset, resolveMotion,
} from '../../core/motion';
import { useEditorStore } from '../state/EditorContext';
import { previewBus } from '../state/previewBus';
import { NumberInput } from '../ui/NumberInput';
import { BezierEditor } from '../ui/BezierEditor';

/** 预设曲线在贝塞尔编辑器里的起点（大致对应同名曲线的手感） */
const CURVE_START: BezierCurve = [0.22, 1, 0.36, 1];

/**
 * 选中的东西的"入场动画"：默认或 15 种预设之一，再选曲线、延迟和时长；高级：自定义贝塞尔曲线。
 * 每次换预设或曲线，画布都会从头播一遍，马上看到效果。
 * 默认：效果元素用效果自带的入场，自由元素跟着页面一起出现。
 *
 * slide 是页面自己的设置，styled 是套用模板后的实际风格：模板给的入场动画也会显示出来，
 * 在它的基础上修改时，整条写进页面自己的设置。自由元素不受模板影响。
 */
export function ItemMotionPanel({ slide, styled, item }: { slide: Slide; styled: Slide; item: SlideItem }) {
  const store = useEditorStore();
  const own = item.kind === 'object' ? item.object.motion : slide.motions?.[item.ref];
  const effective = item.kind === 'object' ? item.object.motion : styled.motions?.[item.ref];
  const motion = effective ? resolveMotion(effective, item.enterAt) : undefined;
  const custom = Array.isArray(motion?.easing);

  const set = (patch: Partial<EnterMotion> | null, replay = true) => {
    store.dispatch(setItemMotion(slide.id, item.ref, patch && { ...effective, ...patch }));
    if (replay) {
      store.sealHistory();
      previewBus.replay();
    }
  };
  const commit = () => { store.sealHistory(); previewBus.replay(); };

  const pickPreset = (id: string) => {
    // 第一次选预设时带上它推荐的曲线；之后换预设保留用户选的曲线和时间
    set(effective ? { preset: id } : { preset: id, easing: findEnterPreset(id)?.easing });
  };

  return (
    <div className="motion-panel">
      <div className="sub-title">
        入场动画{!own && effective && <span className="badge">模板默认</span>}
      </div>
      <div className="chip-grid">
        <button className={'chip' + (!own ? ' on' : '')} onClick={() => set(null)}
          title={item.kind === 'object' ? '跟着页面一起出现' : effective ? '使用模板设定的入场动画' : '使用这个效果自带的入场动画'}>默认</button>
        {ENTER_PRESETS.map((p) => (
          <button key={p.id} className={'chip' + (own?.preset === p.id ? ' on' : '')} onClick={() => pickPreset(p.id)}>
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
          <details className="advanced" open={custom}>
            <summary>高级：自定义曲线</summary>
            {custom ? (
              <BezierEditor value={motion.easing as BezierCurve} onChange={(easing) => set({ easing }, false)} onCommit={commit} />
            ) : (
              <button className="link small" onClick={() => set({ easing: CURVE_START })}>用贝塞尔曲线精确调整</button>
            )}
          </details>
          <div className="row">
            <label className="field compact" htmlFor="motion-delay">
              <span>开始（秒）</span>
              <NumberInput id="motion-delay" step={0.1} value={motion.delay}
                onChange={(delay) => set({ delay: Math.min(ENTER_DELAY_MAX, Math.max(0, delay)) }, false)}
                onCommit={commit} />
            </label>
            <label className="field compact" htmlFor="motion-duration">
              <span>时长（秒）</span>
              <NumberInput id="motion-duration" step={0.1} value={motion.duration}
                onChange={(duration) => set({ duration: Math.min(ENTER_DURATION_MAX, Math.max(ENTER_DURATION_MIN, duration)) }, false)}
                onCommit={commit} />
            </label>
          </div>
        </>
      )}
    </div>
  );
}
