import { useRef, type PointerEvent as ReactPointerEvent } from 'react';
import type { CameraKey, EnterMotion, Slide } from '../../core/model/types';
import { slideItems } from '../../core/objects';
import { ENTER_DELAY_MAX, ENTER_DURATION_MAX, ENTER_DURATION_MIN, resolveMotion } from '../../core/motion';
import { findCameraPreset, resolveCamera } from '../../core/camera';
import { setItemMotion, setSlideCamera } from '../../core/commands';
import { useEditorStore } from '../state/EditorContext';

/** 效果自带入场动画在时间轴上画多长（秒，估计值，和引擎里出画检查用的一致） */
const BUILTIN_BAR = 1.2;
/** 离入场条右端这么多像素以内按下，是调整时长 */
const RESIZE_PX = 8;

type Drag =
  | { kind: 'motion'; ref: string; mode: 'move' | 'resize'; x0: number; base: EnterMotion & { delay: number; duration: number } }
  | { kind: 'key'; index: number; x0: number; keys: CameraKey[] };

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const r2 = (v: number) => Math.round(v * 100) / 100;

/**
 * 高级模式的时间轴：页面里每个东西（自由元素在上，效果元素在下）一行，显示入场动画的开始时间和时长；最下面一行是镜头和关键帧。
 * 拖动入场条改开始时间，拖右端改时长；拖动关键帧改它的时间。点击刻度区跳到那个时间。
 * 文档里的时间是"动画时间"（受整体节奏影响），这里按真实时间显示：真实 = 动画 / 节奏。
 *
 * slide 是页面自己的设置，styled 是套用模板后的实际风格（模板给的入场动画也能拖，拖完写进页面自己的设置）。
 */
export function AdvancedTimeline({ slide, styled, pace, time, onSeek }: {
  slide: Slide; styled: Slide; pace: number; time: number; onSeek: (t: number) => void;
}) {
  const store = useEditorStore();
  const trackRef = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const span = slide.duration;
  const pct = (sec: number) => `${clamp(sec / span, 0, 1) * 100}%`;
  const secPerPx = () => span / (trackRef.current?.clientWidth || 1);
  const camera = styled.camera && resolveCamera(styled.camera);

  const startMotionDrag = (e: ReactPointerEvent<HTMLDivElement>, ref: string, raw: EnterMotion, m: ReturnType<typeof resolveMotion>) => {
    e.stopPropagation();
    const rect = e.currentTarget.getBoundingClientRect();
    const mode = rect.right - e.clientX <= RESIZE_PX ? 'resize' : 'move';
    drag.current = { kind: 'motion', ref, mode, x0: e.clientX, base: { ...raw, ...m } };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const startKeyDrag = (e: ReactPointerEvent<HTMLDivElement>, index: number, keys: CameraKey[]) => {
    e.stopPropagation();
    drag.current = { kind: 'key', index, x0: e.clientX, keys };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onMove = (e: ReactPointerEvent) => {
    const d = drag.current;
    if (!d) return;
    // 屏幕上的秒数是真实时间，写回文档要换成动画时间
    const dt = (e.clientX - d.x0) * secPerPx() * pace;
    if (d.kind === 'motion') {
      const { base } = d;
      const patch = d.mode === 'move'
        ? { delay: r2(clamp(base.delay + dt, 0, ENTER_DELAY_MAX)) }
        : { duration: r2(clamp(base.duration + dt, ENTER_DURATION_MIN, ENTER_DURATION_MAX)) };
      store.dispatch(setItemMotion(slide.id, d.ref, { ...base, ...patch }, '调整入场时间'));
    } else if (styled.camera) {
      const keys = d.keys.map((k, i) => (i === d.index ? { ...k, t: r2(clamp(k.t + dt, 0, span * pace)) } : k));
      // 拖过别的关键帧时不交换顺序，避免时间相同被去重
      const prev = keys[d.index - 1], next = keys[d.index + 1];
      if ((prev && keys[d.index].t <= prev.t) || (next && keys[d.index].t >= next.t)) return;
      store.dispatch(setSlideCamera(slide.id, { ...styled.camera, keys }));
    }
  };

  const onUp = () => {
    if (drag.current) store.sealHistory();
    drag.current = null;
  };

  const seekAt = (e: ReactPointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    onSeek(clamp(((e.clientX - r.left) / r.width) * span, 0, span));
  };

  const ticks = Array.from({ length: Math.floor(span) + 1 }, (_, i) => i);

  return (
    <div className="adv-timeline" onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
      <div className="adv-row adv-ruler">
        <span className="adv-label" />
        <div className="adv-track" ref={trackRef} onPointerDown={seekAt}>
          {ticks.map((s) => <span key={s} className="adv-tick" style={{ left: pct(s) }}>{s}s</span>)}
          <span className="adv-head" style={{ left: pct(time) }} />
        </div>
      </div>

      {slideItems(slide).map((item) => {
        const raw = item.kind === 'object' ? item.object.motion : styled.motions?.[item.ref];
        const m = raw && resolveMotion(raw, item.enterAt);
        const start = (m ? m.delay : item.enterAt) / pace;
        const len = (m ? m.duration : BUILTIN_BAR) / pace;
        const idle = item.kind === 'object' ? '跟着页面一起出现。在右侧选一个入场动画后，可以在这里拖动调整' : '效果自带的入场动画。在右侧换一个入场动画后，可以在这里拖动调整';
        return (
          <div className="adv-row" key={item.ref}>
            <span className="adv-label" title={item.label}>{item.label}</span>
            <div className="adv-track" onPointerDown={seekAt}>
              <div
                className={'adv-bar' + (m ? '' : ' builtin')}
                style={{ left: pct(start), width: `calc(${pct(len)} + 2px)` }}
                title={m ? `开始 ${start.toFixed(2)}s · 时长 ${len.toFixed(2)}s（拖动调整，拖右端改时长）` : idle}
                onPointerDown={raw && m ? (e) => startMotionDrag(e, item.ref, raw, m) : (e) => e.stopPropagation()}
              />
              <span className="adv-head" style={{ left: pct(time) }} />
            </div>
          </div>
        );
      })}

      <div className="adv-row">
        <span className="adv-label">镜头</span>
        <div className="adv-track" onPointerDown={seekAt}>
          {camera && !camera.keys && camera.preset !== 'static' && (
            <div className="adv-bar camera" style={{ left: 0, width: pct(camera.preset === 'drift' ? span : camera.duration / pace) }}
              title={`${findCameraPreset(camera.preset)?.label ?? ''} · 运镜 ${camera.duration}s`} />
          )}
          {camera?.keys?.map((k, i) => (
            <div key={i} className="adv-key" style={{ left: pct(k.t / pace) }} title={`关键帧 ${(k.t / pace).toFixed(2)}s（拖动调整时间）`}
              onPointerDown={(e) => startKeyDrag(e, i, camera.keys!)} />
          ))}
          <span className="adv-head" style={{ left: pct(time) }} />
        </div>
      </div>
    </div>
  );
}
