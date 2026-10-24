import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Engine, holdTime } from '../../engine';
import type { Presentation } from '../../core/model/types';
import { planSlideFrame } from '../../core/timeline';
import { ElementOverlay, type StageControls } from './ElementOverlay';
import { previewBus } from '../state/previewBus';
import { stageStatus } from '../state/stageStatus';
import { styledSlide } from '../../core/templates';
import { resolvePace } from '../../core/motion';
import { AdvancedTimeline } from './AdvancedTimeline';
import { Icon } from '../ui/Icon';

/** 时间轴展开状态记在本机（只是个人习惯，不属于文档） */
const TIMELINE_KEY = 'vppt.timeline';
const readTimelineOpen = () => { try { return localStorage.getItem(TIMELINE_KEY) === '1'; } catch { return false; } };
const writeTimelineOpen = (open: boolean) => { try { localStorage.setItem(TIMELINE_KEY, open ? '1' : '0'); } catch { /* 忽略 */ } };

/**
 * 编辑区中间的画布：循环播放当前这一页（含从上一页进来的转场），可拖动时间轴；
 * 上面叠一层 ElementOverlay，可以直接点选、拖动、缩放页面里的元素。
 * 画面一律按 core/timeline 的画面计划来画，和导出视频完全一致。
 */
export function Stage({ doc, index }: { doc: Presentation; index: number }) {
  const slide = doc.slides[index];
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<Engine>();
  const [playing, setPlaying] = useState(true);
  const [time, setTime] = useState(0);
  const [timelineOpen, setTimelineOpen] = useState(readTimelineOpen);
  const state = useRef({ playing: true, t: 0, last: 0, duration: slide.duration });
  state.current.playing = playing;
  state.current.duration = slide.duration;
  /** 渲染循环每帧按最新的文档和页码出画面计划 */
  const docRef = useRef({ doc, index });
  docRef.current = { doc, index };
  /** 每画完一帧通知一次（选择框要跟着画面更新） */
  const frameListeners = useRef(new Set<() => void>());

  useEffect(() => {
    const canvas = canvasRef.current!;
    const engine = new Engine(canvas, 960, 540);
    engineRef.current = engine;
    const ro = new ResizeObserver(() => {
      const w = wrapRef.current!.clientWidth;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      engine.setSize(Math.round(w * dpr), Math.round((w * 9) / 16 * dpr));
    });
    ro.observe(wrapRef.current!);
    let raf = 0;
    const loop = (now: number) => {
      const s = state.current;
      const dt = s.last ? (now - s.last) / 1000 : 0;
      s.last = now;
      if (s.playing) {
        s.t += dt;
        if (s.t > s.duration + 0.6) s.t = 0; // 末尾留一点黑场再循环
        setTime(s.t);
      }
      if (engine.ready) {
        engine.renderPlan(planSlideFrame(docRef.current.doc, docRef.current.index, s.t));
        frameListeners.current.forEach((fn) => fn());
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); engine.dispose(); };
  }, []);

  // 这一页（和转场的上一页）的实际内容与风格。只有它变了才需要重新准备场景；
  // 引擎会判断是重建场景，还是只同步布局、动画、镜头（拖动元素时很轻）
  const plan0 = planSlideFrame(doc, index, 0);
  const prepareKey = JSON.stringify([plan0.main.slide, plan0.from?.slide, doc.theme]);
  // 内容（效果、文字、图片、主题色、画面风格、字体）一变就从头播放（暂停编辑时保持当前画面）
  const contentKey = JSON.stringify([slide.id, slide.effect, slide.variant, slide.look, slide.props, doc.theme.accent, doc.theme.look, doc.theme.font]);
  const lastContent = useRef('');
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.prepare(plan0, doc.theme).then(() => {
      if (lastContent.current !== contentKey && state.current.playing) state.current.t = 0;
      lastContent.current = contentKey;
      if (engine.view.slideId === slide.id) stageStatus.setOutOfFrame(slide.id, engine.view.elementsOutOfFrame(slide.duration));
    });
  }, [prepareKey]);

  // 别处（例如换了入场动画）请求从头播放
  useEffect(() => previewBus.onReplay(() => {
    state.current.t = 0;
    state.current.playing = true;
    setPlaying(true);
  }), []);

  const seek = (t: number) => { state.current.t = t; setTime(t); };

  // 给属性面板用的操作：当前时间、跳转、取机位（添加镜头关键帧）
  useEffect(() => {
    stageStatus.setApi({
      time: () => state.current.t,
      seek: (t) => { state.current.playing = false; setPlaying(false); state.current.t = t; setTime(t); },
      cameraAt: (t) => { const e = engineRef.current; return e?.view.ready ? e.view.cameraAt(t) : null; },
    });
    return () => stageStatus.setApi(null);
  }, []);

  // 进入编辑：停在定格帧，并立刻画出来，保证接下来的点选用的就是这一帧的画面
  const freezeForEditing = useCallback(() => {
    const s = state.current;
    if (!s.playing) return;
    setPlaying(false);
    s.playing = false;
    s.t = holdTime(s.duration);
    setTime(s.t);
    const engine = engineRef.current;
    const { doc, index } = docRef.current;
    if (engine?.ready) engine.renderPlan(planSlideFrame(doc, index, s.t));
  }, []);

  const onFrame = useCallback((fn: () => void) => {
    frameListeners.current.add(fn);
    return () => { frameListeners.current.delete(fn); };
  }, []);

  const controls = useMemo<StageControls>(
    () => ({ engine: () => engineRef.current, freezeForEditing, onFrame }),
    [freezeForEditing, onFrame],
  );

  return (
    <div className="preview">
      <div className="stage" ref={wrapRef}>
        <canvas ref={canvasRef} />
        <ElementOverlay slide={slide} controls={controls} paused={!playing} />
      </div>
      <div className="transport">
        <button className="play-btn" onClick={() => setPlaying(!playing)} aria-label={playing ? '暂停' : '播放'} title={playing ? '暂停' : '播放'}>
          <Icon name={playing ? 'pause' : 'play'} size={14} />
        </button>
        <input
          type="range" className="scrubber" aria-label="播放位置" min={0} max={slide.duration} step={0.01} value={Math.min(time, slide.duration)}
          onChange={(e) => { setPlaying(false); seek(Number(e.target.value)); }}
        />
        <span className="time">{Math.min(time, slide.duration).toFixed(1)}s / {slide.duration}s</span>
        <span className="transport-sep" />
        <button className={'btn small ghost' + (timelineOpen ? ' active' : '')} aria-pressed={timelineOpen}
          title="高级模式：逐个元素调整入场时间，查看镜头关键帧"
          onClick={() => { setTimelineOpen(!timelineOpen); writeTimelineOpen(!timelineOpen); }}>
          <Icon name="timeline" size={14} />时间轴
        </button>
      </div>
      {timelineOpen && (
        <AdvancedTimeline slide={slide} styled={styledSlide(doc, slide)} pace={resolvePace(doc.theme.pace)} time={Math.min(time, slide.duration)}
          onSeek={(t) => { setPlaying(false); seek(t); }} />
      )}
      <p className="hint center-tip">
        {playing ? '点击画面里的文字或图片，就能直接拖动、缩放。' : '拖动元素移动，拖四角缩放；按住 Alt 不吸附，方向键微调，Esc 取消选择。'}
      </p>
    </div>
  );
}
