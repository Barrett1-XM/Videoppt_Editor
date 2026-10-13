import { useEffect, useRef, useState } from 'react';
import { Engine, fadeAt } from '../../engine';
import type { Slide, Theme } from '../../core/model/types';

/** 编辑区中间的画布：循环播放当前这一页，可拖动时间轴 */
export function Stage({ slide, theme }: { slide: Slide; theme: Theme }) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<Engine>();
  const [playing, setPlaying] = useState(true);
  const [time, setTime] = useState(0);
  const state = useRef({ playing: true, t: 0, last: 0, duration: slide.duration });
  state.current.playing = playing;
  state.current.duration = slide.duration;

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
      if (engine.ready) engine.render(s.t, fadeAt(s.t, s.duration));
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); engine.dispose(); };
  }, []);

  // 内容一变就重新加载并从头播放
  useEffect(() => {
    engineRef.current?.load(slide, theme).then(() => {
      if (state.current.playing) state.current.t = 0;
    });
  }, [slide.effect, JSON.stringify(slide.props), theme.accent]);

  const seek = (t: number) => { state.current.t = t; setTime(t); };

  return (
    <div className="preview">
      <div className="stage" ref={wrapRef}>
        <canvas ref={canvasRef} />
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
    </div>
  );
}
