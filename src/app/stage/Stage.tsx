import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type DragEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { Engine, holdTime } from '../../engine';
import type { Presentation } from '../../core/model/types';
import { planSlideFrame } from '../../core/timeline';
import { deckChrome } from '../../core/footer';
import { SelectionOverlay } from './SelectionOverlay';
import type { StageControls } from './controls';
import { EyedropperLayer } from './EyedropperLayer';
import { insertVideoFile } from '../actions/media';
import { previewBus } from '../state/previewBus';
import { stageStatus } from '../state/stageStatus';
import { styledSlide } from '../../core/templates';
import { resolvePace } from '../../core/motion';
import { AdvancedTimeline } from './AdvancedTimeline';
import { Icon } from '../ui/Icon';
import { useEditorStore } from '../state/EditorContext';
import { insertImageFile } from '../actions/objects';
import { RenderQuality } from './renderQuality';
import { deckAspect, framePixels, stageFrame } from '../../core/layout/aspect';
import { AUTO_PLAYBACK, LAYOUT_PLAYBACK } from '../../core/builds';
import { removeGuide } from '../../core/commands';
import { useEditor } from '../state/EditorContext';
import { useElementSize } from '../ui/useElementSize';
import { useViewPrefs, viewPrefs } from '../state/viewPrefs';
import { Ruler } from './Ruler';
import { GridLayer, GuideLayer, useGuideDrag } from './GuideLayer';

/** 时间轴展开状态记在本机（只是个人习惯，不属于文档） */
const TIMELINE_KEY = 'vppt.timeline';
const readTimelineOpen = () => { try { return localStorage.getItem(TIMELINE_KEY) === '1'; } catch { return false; } };
const writeTimelineOpen = (open: boolean) => { try { localStorage.setItem(TIMELINE_KEY, open ? '1' : '0'); } catch { /* 忽略 */ } };

/** 暂停时就算没有变化，也每隔这么久重画一次（兜底：字体、图片晚到这类没有通知的变化） */
const IDLE_REDRAW_MS = 1000;
/** 标尺的厚度（像素） */
const RULER_PX = 20;
/** 放大以后画面四周留的空白（像素），边上的手柄也能拖到 */
const ZOOM_PAD = 56;
/** 渲染分辨率的上限（像素宽）：放得很大时画布用 CSS 放大，不让显卡画超大的图 */
const MAX_RENDER_W = 3840;
/** Ctrl + 滚轮缩放的灵敏度 */
const WHEEL_ZOOM = 0.0015;

/** 正在往输入框里打字时，空格不是"拖动画布" */
const typingTarget = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));

/**
 * 编辑区中间的画布：循环播放当前这一页（含从上一页进来的转场），可拖动时间轴；
 * 上面叠一层 SelectionOverlay，可以直接点选、拖动、缩放、旋转页面里的东西，双击直接打字；图片可以直接拖进来。
 * 画面一律按 core/timeline 的画面计划来画，和导出视频完全一致。
 *
 * 画布可以缩放（Ctrl + 滚轮、状态栏、Ctrl + = / -），放大后用滚动条、按住空格拖动或按住鼠标中键拖动来平移；
 * 可以打开标尺、网格和参考线（见 state/viewPrefs）。
 */
export function Stage({ doc, index }: { doc: Presentation; index: number }) {
  const store = useEditorStore();
  const slide = doc.slides[index];
  const wrapRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const prefs = useViewPrefs();
  const guides = useEditor((st) => st.doc.guides);
  const selection = useEditor((st) => st.selection);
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
    const engine = new Engine(canvas, 960, 540, { media: { mode: 'live' } });
    engineRef.current = engine;
    const quality = new RenderQuality();
    const resize = () => {
      const css = wrapRef.current!.clientWidth;
      if (!css) return;
      const k = Math.min(window.devicePixelRatio || 1, 2) * quality.scale;
      const w = Math.min(MAX_RENDER_W, css * k);
      engine.setSize(Math.round(w), Math.round(w / deckAspect(docRef.current.doc)));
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
  // 拖进画面：图片和视频放在松手的位置（读不了的视频静默跳过，插入按钮那里会说明原因）
  const droppable = (type: string) => type.startsWith('image/') || type.startsWith('video/');
  const onDragOver = (e: DragEvent) => {
    if ([...e.dataTransfer.items].some((i) => i.kind === 'file' && droppable(i.type))) {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
    }
  };
  const onDrop = (e: DragEvent) => {
    const files = [...e.dataTransfer.files].filter((f) => droppable(f.type));
    if (!files.length) return;
    e.preventDefault();
    const b = wrapRef.current!.getBoundingClientRect();
    const at: [number, number] = [(e.clientX - b.left) / b.width, (e.clientY - b.top) / b.height];
    for (const f of files) {
      if (f.type.startsWith('video/')) insertVideoFile(store, f, at).catch(() => {});
      else void insertImageFile(store, f, at);
    }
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

  // ---- 缩放、平移、标尺 ----
  const ratio = deckAspect(doc);
  const area = useElementSize(frameRef);
  const rulers = prefs.rulers;
  const availW = Math.max(0, area.w - (rulers ? RULER_PX : 0));
  // 适应窗口时画面的大小：和以前一样，比 16:9 窄的比例高度和 16:9 时一样
  const fitW = Math.min(availW, (availW * 9 / 16) * ratio);
  const fitH = fitW / ratio;
  const zoom = prefs.zoom;
  const stageW = fitW * zoom, stageH = fitH * zoom;
  const scrolls = zoom > 1;
  const contentW = scrolls ? Math.max(availW, stageW + 2 * ZOOM_PAD) : availW;
  const contentH = scrolls ? Math.max(fitH, stageH + 2 * ZOOM_PAD) : fitH;
  const stageLeft = (contentW - stageW) / 2, stageTop = (contentH - stageH) / 2;
  const [scroll, setScroll] = useState({ x: 0, y: 0 });
  /** 缩放时保持不动的那一点：画面上的位置（0～1）和它在视口里的位置（像素） */
  const anchor = useRef<{ fx: number; fy: number; vx: number; vy: number } | null>(null);
  const lastZoom = useRef(zoom);

  // 换了缩放：按住的那一点（滚轮在哪就是哪，否则是视口中心）留在原地
  useLayoutEffect(() => {
    const vp = viewportRef.current;
    if (!vp || lastZoom.current === zoom) return;
    const prev = lastZoom.current;
    lastZoom.current = zoom;
    const a = anchor.current ?? (() => {
      const prevW = fitW * prev, prevH = fitH * prev;
      const prevLeft = prev > 1 ? (Math.max(availW, prevW + 2 * ZOOM_PAD) - prevW) / 2 : (availW - prevW) / 2;
      const prevTop = prev > 1 ? (Math.max(fitH, prevH + 2 * ZOOM_PAD) - prevH) / 2 : (fitH - prevH) / 2;
      const vx = vp.clientWidth / 2, vy = vp.clientHeight / 2;
      return { fx: (vp.scrollLeft + vx - prevLeft) / prevW, fy: (vp.scrollTop + vy - prevTop) / prevH, vx, vy };
    })();
    anchor.current = null;
    vp.scrollLeft = stageLeft + a.fx * stageW - a.vx;
    vp.scrollTop = stageTop + a.fy * stageH - a.vy;
    setScroll({ x: vp.scrollLeft, y: vp.scrollTop });
  }, [zoom]);

  // Ctrl / ⌘ + 滚轮：以鼠标为中心缩放（要阻止浏览器自己的页面缩放，所以用原生监听）
  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const b = wrapRef.current!.getBoundingClientRect();
      const v = vp.getBoundingClientRect();
      anchor.current = { fx: (e.clientX - b.left) / b.width, fy: (e.clientY - b.top) / b.height, vx: e.clientX - v.left, vy: e.clientY - v.top };
      viewPrefs.set({ zoom: viewPrefs.get().zoom * Math.exp(-e.deltaY * WHEEL_ZOOM) });
    };
    vp.addEventListener('wheel', onWheel, { passive: false });
    return () => vp.removeEventListener('wheel', onWheel);
  }, []);

  // 按住空格：拖动平移画布（和设计软件一样）
  const [spaceDown, setSpaceDown] = useState(false);
  useEffect(() => {
    const down = (e: KeyboardEvent) => { if (e.code === 'Space' && !e.repeat && !typingTarget(e.target)) { setSpaceDown(true); if (viewPrefs.get().zoom > 1) e.preventDefault(); } };
    const up = (e: KeyboardEvent) => { if (e.code === 'Space') setSpaceDown(false); };
    const blur = () => setSpaceDown(false);
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); window.removeEventListener('blur', blur); };
  }, []);
  const [panning, setPanning] = useState(false);
  const onPanDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    const vp = viewportRef.current;
    if (!vp || !scrolls || !(e.button === 1 || (e.button === 0 && spaceDown))) return;
    e.preventDefault();
    e.stopPropagation();
    const start = { x: e.clientX, y: e.clientY, left: vp.scrollLeft, top: vp.scrollTop };
    setPanning(true);
    const move = (ev: PointerEvent) => {
      vp.scrollLeft = start.left - (ev.clientX - start.x);
      vp.scrollTop = start.top - (ev.clientY - start.y);
    };
    const up = () => {
      setPanning(false);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  // 参考线和网格
  const frame = stageFrame(ratio);
  const units = framePixels(ratio);
  const unitSize = { w: units.width, h: units.height };
  const guideDrag = useGuideDrag(store, () => wrapRef.current, frame, unitSize);
  const gridStep = (prefs.gridSize / units.width) * stageW;

  // 标尺上标出选中的东西的范围（像素单位）
  const [selRange, setSelRange] = useState<{ x: [number, number]; y: [number, number] } | null>(null);
  const selKey = selection.join('|');
  useEffect(() => {
    if (!rulers) return setSelRange(null);
    const measure = () => {
      const r = selection.length ? engineRef.current?.view.itemsRect(selection) : null;
      const next = r ? { x: [r.x * units.width, (r.x + r.w) * units.width] as [number, number], y: [r.y * units.height, (r.y + r.h) * units.height] as [number, number] } : null;
      setSelRange((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
    };
    measure();
    return onFrame(measure);
  }, [rulers, selKey, units.width, units.height]);

  return (
    <div className="preview">
      <div ref={frameRef} className={'stage-frame' + (rulers ? ' with-rulers' : '')} style={{ ['--ruler' as string]: `${RULER_PX}px` }}>
        {rulers && (
          <>
            <div className="ruler-corner" title="标尺单位：像素（1920 宽的成片）" />
            <Ruler orientation="horizontal" length={availW} thickness={RULER_PX} offset={stageLeft - scroll.x} stageLength={stageW} units={units.width}
              highlight={selRange?.x} onPointerDown={(e) => guideDrag.start('y', e)} />
            <Ruler orientation="vertical" length={fitH} thickness={RULER_PX} offset={stageTop - scroll.y} stageLength={stageH} units={units.height}
              highlight={selRange?.y} onPointerDown={(e) => guideDrag.start('x', e)} />
          </>
        )}
        <div
          ref={viewportRef}
          className={'stage-viewport' + (scrolls ? ' zoomed' : '') + (spaceDown && scrolls ? ' pan-ready' : '') + (panning ? ' panning' : '')}
          style={{ width: availW, height: fitH }}
          onScroll={(e) => setScroll({ x: e.currentTarget.scrollLeft, y: e.currentTarget.scrollTop })}
          onPointerDownCapture={onPanDown}
        >
          <div className="stage-content" style={{ width: contentW, height: contentH }}>
            <div className="stage" ref={wrapRef} onDragOver={onDragOver} onDrop={onDrop}
              style={{ left: stageLeft, top: stageTop, width: stageW, height: stageH }}>
              <canvas ref={canvasRef} />
              {prefs.grid && <GridLayer step={gridStep} size={{ w: stageW, h: stageH }} />}
              <SelectionOverlay slide={slide} controls={controls} paused={!playing} />
              <EyedropperLayer controls={controls} />
              {(prefs.guides || guideDrag.drag) && (
                <GuideLayer guides={prefs.guides ? guides ?? [] : []} frame={frame} units={unitSize} api={guideDrag}
                  onRemove={(id) => store.dispatch(removeGuide(id))} />
              )}
            </div>
          </div>
        </div>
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
