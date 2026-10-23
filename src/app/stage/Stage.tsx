import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Engine, fadeAt, holdTime } from '../../engine';
import type { Slide, Theme } from '../../core/model/types';
import { ElementOverlay, type StageControls } from './ElementOverlay';
import { previewBus } from '../state/previewBus';

/**
 * 编辑区中间的画布：循环播放当前这一页，可拖动时间轴；
 * 上面叠一层 ElementOverlay，可以直接点选、拖动、缩放页面里的元素。
 */
export function Stage({ slide, theme }: { slide: Slide; theme: Theme }) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<Engine>();
  const [playing, setPlaying] = useState(true);
  const [time, setTime] = useState(0);
  const state = useRef({ playing: true, t: 0, last: 0, duration: slide.duration });
  state.current.playing = playing;
  state.current.duration = slide.duration;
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
        engine.render(s.t, fadeAt(s.t, s.duration));
        frameListeners.current.forEach((fn) => fn());
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); engine.dispose(); };
  }, []);

  // 内容一变就重新加载并从头播放（暂停编辑时保持当前画面）
  useEffect(() => {
    engineRef.current?.load(slide, theme).then(() => {
      if (state.current.playing) state.current.t = 0;
    });
  }, [slide.effect, JSON.stringify(slide.props), theme.accent]);

  // 只改了布局、入场动画或节奏：不重建场景，立即生效
  useEffect(() => {
    engineRef.current?.setLayout(slide.elements);
  }, [JSON.stringify(slide.elements)]);
  useEffect(() => {
    engineRef.current?.setMotions(slide.motions);
  }, [JSON.stringify(slide.motions)]);
  useEffect(() => {
    engineRef.current?.setPace(theme.pace);
  }, [theme.pace]);

  // 别处（例如换了入场动画）请求从头播放
  useEffect(() => previewBus.onReplay(() => {
    state.current.t = 0;
    state.current.playing = true;
    setPlaying(true);
  }), []);

  const seek = (t: number) => { state.current.t = t; setTime(t); };

  // 进入编辑：停在定格帧，并立刻画出来，保证接下来的点选用的就是这一帧的画面
  const freezeForEditing = useCallback(() => {
    const s = state.current;
    if (!s.playing) return;
    setPlaying(false);
    s.playing = false;
    s.t = holdTime(s.duration);
    setTime(s.t);
    const engine = engineRef.current;
    if (engine?.ready) engine.render(s.t, fadeAt(s.t, s.duration));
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
        <button className="icon" onClick={() => setPlaying(!playing)} title={playing ? '暂停' : '播放'}>
          {playing ? '❚❚' : '▶'}
        </button>
        <input
          type="range" min={0} max={slide.duration} step={0.01} value={Math.min(time, slide.duration)}
          onChange={(e) => { setPlaying(false); seek(Number(e.target.value)); }}
        />
        <span className="time">{Math.min(time, slide.duration).toFixed(1)}s / {slide.duration}s</span>
      </div>
      <p className="muted small center-tip">
        {playing ? '点击画面里的文字或图片，就能直接拖动、缩放。' : '拖动元素移动，拖四角缩放；按住 Alt 不吸附，方向键微调，Esc 取消选择。'}
      </p>
    </div>
  );
}
