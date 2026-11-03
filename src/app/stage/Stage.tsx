import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import { Engine, holdTime } from '../../engine';
import type { Presentation } from '../../core/model/types';
import { planSlideFrame } from '../../core/timeline';
import { deckChrome } from '../../core/footer';
import { SelectionOverlay } from './SelectionOverlay';
import type { StageControls } from './controls';
import { previewBus } from '../state/previewBus';
import { stageStatus } from '../state/stageStatus';
import { styledSlide } from '../../core/templates';
import { resolvePace } from '../../core/motion';
import { AdvancedTimeline } from './AdvancedTimeline';
import { Icon } from '../ui/Icon';
import { useEditorStore } from '../state/EditorContext';
import { insertImageFile } from '../actions/objects';
import { RenderQuality } from './renderQuality';
import { deckAspect } from '../../core/layout/aspect';
import { AUTO_PLAYBACK, LAYOUT_PLAYBACK } from '../../core/builds';

/** 时间轴展开状态记在本机（只是个人习惯，不属于文档） */
const TIMELINE_KEY = 'vppt.timeline';
const readTimelineOpen = () => { try { return localStorage.getItem(TIMELINE_KEY) === '1'; } catch { return false; } };
const writeTimelineOpen = (open: boolean) => { try { localStorage.setItem(TIMELINE_KEY, open ? '1' : '0'); } catch { /* 忽略 */ } };

/** 暂停时就算没有变化，也每隔这么久重画一次（兜底：字体、图片晚到这类没有通知的变化） */
const IDLE_REDRAW_MS = 1000;

/**
 * 编辑区中间的画布：循环播放当前这一页（含从上一页进来的转场），可拖动时间轴；
 * 上面叠一层 SelectionOverlay，可以直接点选、拖动、缩放、旋转页面里的东西，双击直接打字；图片可以直接拖进来。
 * 画面一律按 core/timeline 的画面计划来画，和导出视频完全一致。
 */
export function Stage({ doc, index }: { doc: Presentation; index: number }) {
  const store = useEditorStore();
  const slide = doc.slides[index];
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<Engine>();
  const [playing, setPlaying] = useState(true);
  const [time, setTime] = useState(0);
  const [timelineOpen, setTimelineOpen] = useState(readTimelineOpen);
  /** layout：停在编辑用的定格画面，点击动画不播，所有东西都在原位，方便点选（见 core/builds） */
  const state = useRef({ playing: true, t: 0, last: 0, duration: slide.duration, layout: false });
  state.current.playing = playing;
  state.current.duration = slide.duration;
  /** 渲染循环每帧按最新的文档和页码出画面计划 */
  const docRef = useRef({ doc, index });
  docRef.current = { doc, index };
  /** 每画完一帧通知一次（选择框要跟着画面更新） */
  const frameListeners = useRef(new Set<() => void>());
  /** 暂停时下一帧要不要重画。文档每次变化（这里每次渲染）都要 */
  const redraw = useRef(true);
  redraw.current = true;

  /** 预览画面：播放和拖时间轴时点击动画自动按顺序点，编辑时的定格画面不播 */
  const framePlan = (t: number, layout: boolean) =>
    planSlideFrame(docRef.current.doc, docRef.current.index, t, layout ? LAYOUT_PLAYBACK : AUTO_PLAYBACK);

  /** 按画布宽度和画面比例重设渲染尺寸 */
  const resizeRef = useRef<() => void>(() => {});
  const aspect = deckAspect(doc);

  useEffect(() => {
    const canvas = canvasRef.current!;
    const engine = new Engine(canvas, 960, 540);
    engineRef.current = engine;
    const quality = new RenderQuality();
    const resize = () => {
      const w = wrapRef.current!.clientWidth;
      const k = Math.min(window.devicePixelRatio || 1, 2) * quality.scale;
      engine.setSize(Math.round(w * k), Math.round((w / deckAspect(docRef.current.doc)) * k));
      redraw.current = true;
    };
    resizeRef.current = resize;
    const ro = new ResizeObserver(resize);
    ro.observe(wrapRef.current!);
    let raf = 0;
    let lastDraw = 0;
    const loop = (now: number) => {
      const s = state.current;
      const dt = s.last ? (now - s.last) / 1000 : 0;
      s.last = now;
      if (s.playing) {
        s.t += dt;
        if (s.t > s.duration + 0.6) s.t = 0; // 末尾留一点黑场再循环
        setTime(s.t);
        // 播放时按帧间隔调整清晰度：普通笔记本带不动时先降分辨率保流畅，空闲了再升回来
        if (quality.sample(dt)) resize();
      }
      // 暂停编辑时画面不动，只在有变化（改了东西、拖时间轴、换大小）时重画，不白白占着显卡
      const due = s.playing || redraw.current || now - lastDraw > IDLE_REDRAW_MS;
      if (engine.ready && due) {
        redraw.current = false;
        lastDraw = now;
        engine.renderPlan(framePlan(s.t, s.layout));
        frameListeners.current.forEach((fn) => fn());
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); engine.dispose(); };
  }, []);

  // 换了画面比例：画布的形状由 CSS 变量改好了，渲染尺寸跟着改
  useEffect(() => resizeRef.current(), [aspect]);

  // 这一页（和转场的上一页）的实际内容与风格。只有它变了才需要重新准备场景；
  // 引擎会判断是重建场景，还是只同步布局、动画、镜头（拖动元素时很轻）
  const plan0 = planSlideFrame(doc, index, 0);
  const chrome = useMemo(() => deckChrome(doc), [doc]);
  const prepareKey = JSON.stringify([plan0.main.slide, plan0.from?.slide, doc.theme, chrome(plan0.main.slide.id), plan0.from && chrome(plan0.from.slide.id)]);
  // 内容（效果、文字、图片、主题色、画面风格、字体）一变就从头播放（暂停编辑时保持当前画面）
  const contentKey = JSON.stringify([slide.id, slide.effect, slide.variant, slide.look, slide.props, doc.theme.accent, doc.theme.look, doc.theme.font]);
  const lastContent = useRef('');
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.prepare(plan0, doc.theme, chrome).then(() => {
      redraw.current = true;
      if (lastContent.current !== contentKey && state.current.playing) state.current.t = 0;
      lastContent.current = contentKey;
      if (engine.view.slideId === slide.id) stageStatus.setOutOfFrame(slide.id, engine.view.elementsOutOfFrame(slide.duration));
    });
  }, [prepareKey]);

  // 别处（例如换了入场动画、点了"预览点击动画"）请求从头播放
  useEffect(() => previewBus.onReplay(() => {
    state.current.t = 0;
    state.current.playing = true;
    state.current.layout = false;
    setPlaying(true);
  }), []);

  const seek = (t: number) => { state.current.t = t; state.current.layout = false; setTime(t); redraw.current = true; };

  // 进入编辑：停在定格帧，并立刻画出来，保证接下来的点选用的就是这一帧的画面
  const freezeForEditing = useCallback(() => {
    const s = state.current;
    if (!s.playing) return;
    setPlaying(false);
    s.playing = false;
    s.t = holdTime(s.duration);
    s.layout = true;
    setTime(s.t);
    const engine = engineRef.current;
    if (engine?.ready) engine.renderPlan(framePlan(s.t, true));
  }, []);

  // 给属性面板、功能区用的操作：当前时间、跳转、取机位、量位置（对齐、插入到画面中心）
  useEffect(() => {
    const view = () => { const e = engineRef.current; return e?.view.ready ? e.view : undefined; };
    stageStatus.setApi({
      time: () => state.current.t,
      seek: (t) => { state.current.playing = false; setPlaying(false); seek(t); },
      cameraAt: (t) => view()?.cameraAt(t) ?? null,
      freeze: freezeForEditing,
      itemRect: (ref) => view()?.itemRect(ref) ?? null,
      itemDragDelta: (ref, from, to) => view()?.itemDragDelta(ref, from, to) ?? [0, 0],
      stagePoint: (p) => view()?.stagePoint(p) ?? null,
      objectSize: (id) => view()?.objectSize(id) ?? null,
    });
    return () => stageStatus.setApi(null);
  }, [freezeForEditing]);

  // 从电脑里把图片拖到画布上：放在松手的位置
  const onDragOver = (e: DragEvent) => {
    if ([...e.dataTransfer.items].some((i) => i.kind === 'file' && i.type.startsWith('image/'))) {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
    }
  };
  const onDrop = (e: DragEvent) => {
    const files = [...e.dataTransfer.files].filter((f) => f.type.startsWith('image/'));
    if (!files.length) return;
    e.preventDefault();
    const b = wrapRef.current!.getBoundingClientRect();
    const at: [number, number] = [(e.clientX - b.left) / b.width, (e.clientY - b.top) / b.height];
    files.forEach((f) => void insertImageFile(store, f, at));
  };

  const onFrame = useCallback((fn: () => void) => {
    frameListeners.current.add(fn);
    return () => { frameListeners.current.delete(fn); };
  }, []);

  const invalidate = useCallback(() => { redraw.current = true; }, []);
  const controls = useMemo<StageControls>(
    () => ({ engine: () => engineRef.current, freezeForEditing, onFrame, invalidate }),
    [freezeForEditing, onFrame, invalidate],
  );

  return (
    <div className="preview">
      <div className="stage" ref={wrapRef} onDragOver={onDragOver} onDrop={onDrop}>
        <canvas ref={canvasRef} />
        <SelectionOverlay slide={slide} controls={controls} paused={!playing} />
      </div>
      <div className="transport">
        <button className="play-btn" onClick={() => { state.current.layout = false; setPlaying(!playing); }} aria-label={playing ? '暂停' : '播放'} title={playing ? '暂停' : '播放'}>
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
        {playing
          ? '点击画面里的东西就能直接编辑；用上面功能区的"文本""形状""图片"添加新内容。'
          : '拖动移动、拖手柄缩放旋转，双击直接打字；Shift 加选或框选，按住 Alt 不吸附，方向键微调。'}
      </p>
    </div>
  );
}
