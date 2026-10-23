import { useEffect, useRef, useState } from 'react';
import { Engine } from '../../engine';
import type { Presentation, Slide, TransitionSpec } from '../../core/model/types';
import { fadeAt, manualEntryTime, planManualTransition, type FramePlan } from '../../core/timeline';
import { styledSlide } from '../../core/templates';
import { MusicPlayer } from '../../services/audio/soundtrack';

/** 一次翻页：从哪页、在页内第几秒离开，到哪页，用什么转场 */
interface Turn {
  from: Slide;
  fromT: number;
  to: Slide;
  toIndex: number;
  spec: TransitionSpec | undefined;
  /** 转场开始的时刻（performance.now），场景准备好之前为 0 */
  start: number;
}

/**
 * 放映模式：全屏，每一页播完入场动画后停在最后的状态（背景仍在缓动），
 * 点击 / 空格 / → 翻到下一页，← 上一页，Esc 退出。翻页时播放这一页设置的转场。
 */
export function Presenter({ doc, start, onExit }: { doc: Presentation; start: number; onExit: () => void }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [index, setIndex] = useState(start);
  const [hint, setHint] = useState(true);

  useEffect(() => {
    const engine = new Engine(canvasRef.current!, 1920, 1080);
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      engine.setSize(Math.round(window.innerWidth * dpr), Math.round(window.innerHeight * dpr));
    };
    resize();
    window.addEventListener('resize', resize);
    rootRef.current?.requestFullscreen?.().catch(() => {});

    const slides = doc.slides.map((s) => styledSlide(doc, s));
    /** 当前页、它开始播放的时刻、正在进行的翻页、是否还在开场第一页 */
    const s = { index: start, t0: 0, turn: null as Turn | null, loaded: false, opening: true };
    const single = (i: number, t: number, fade = 1): FramePlan => ({ main: { slide: slides[i], t, fade } });

    // 背景音乐和第一页同时开始；放映是手动翻页的，音乐循环播放直到退出
    const music = new MusicPlayer();
    engine.prepare(single(start, 0), doc.theme).then(() => {
      s.t0 = performance.now();
      s.loaded = true;
      if (doc.music) music.play(doc.music).catch(() => {}); // 音乐出错不影响放映
    });

    const go = (d: number) => {
      const next = s.index + d;
      if (next < 0) return;
      if (next >= slides.length) { exit(); return; }
      if (s.turn || !s.loaded) return;
      const now = performance.now();
      // 往后翻用下一页的转场；往回翻倒放离开这一页时的转场
      const spec = d > 0 ? slides[next].transition : slides[s.index].transition;
      const turn: Turn = { from: slides[s.index], fromT: (now - s.t0) / 1000, to: slides[next], toIndex: next, spec, start: 0 };
      s.turn = turn;
      const plan = planManualTransition(turn.from, turn.fromT, turn.to, 0, spec)!;
      engine.prepare(plan, doc.theme).then(() => {
        // 准备场景期间上一页一直在播，转场从它此刻的画面接上
        const ready = performance.now();
        turn.fromT += (ready - now) / 1000;
        turn.start = ready;
      });
    };
    const exit = () => { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); onExit(); };
    const onKey = (e: KeyboardEvent) => {
      if (['ArrowRight', 'ArrowDown', ' ', 'PageDown', 'Enter'].includes(e.key)) { e.preventDefault(); go(1); }
      else if (['ArrowLeft', 'ArrowUp', 'PageUp'].includes(e.key)) { e.preventDefault(); go(-1); }
      else if (e.key === 'Escape') exit();
    };
    const onFs = () => { if (!document.fullscreenElement) onExit(); };
    window.addEventListener('keydown', onKey);
    document.addEventListener('fullscreenchange', onFs);
    const click = (e: MouseEvent) => go(e.clientX < window.innerWidth * 0.2 ? -1 : 1);
    canvasRef.current!.addEventListener('click', click);
    const hintTimer = setTimeout(() => setHint(false), 3500);

    const framePlan = (now: number): FramePlan => {
      const turn = s.turn;
      if (turn && turn.start) {
        const elapsed = (now - turn.start) / 1000;
        const plan = planManualTransition(turn.from, turn.fromT, turn.to, elapsed, turn.spec);
        if (plan) return plan;
        // 转场结束：下一页成为当前页，接着转场里已经播过的时间继续
        s.index = turn.toIndex;
        s.t0 = now - manualEntryTime(turn.spec, elapsed) * 1000;
        s.opening = false;
        s.turn = null;
        setIndex(turn.toIndex);
      }
      const t = (now - s.t0) / 1000;
      // 第一页开场从黑场淡入；之后每页停在最后的画面等翻页，不淡出
      return single(s.index, t, s.opening ? fadeAt(t, Infinity, false) : 1);
    };

    let raf = 0;
    const loop = (now: number) => {
      if (s.loaded) engine.renderPlan(framePlan(now));
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(hintTimer);
      window.removeEventListener('resize', resize);
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('fullscreenchange', onFs);
      music.stop();
      engine.dispose();
    };
  }, []);

  return (
    <div className="presenter" ref={rootRef}>
      <canvas ref={canvasRef} />
      <div className={'presenter-hint' + (hint ? '' : ' hide')}>
        点击或按 → 翻页 · ← 返回 · Esc 退出 &nbsp; {index + 1} / {doc.slides.length}
      </div>
    </div>
  );
}
