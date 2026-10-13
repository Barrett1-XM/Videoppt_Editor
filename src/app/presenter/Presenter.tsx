import { useEffect, useRef, useState } from 'react';
import { Engine, fadeAt } from '../../engine';
import type { Presentation } from '../../core/model/types';

const OUT = 0.45;

/**
 * 放映模式：全屏，每一页播完入场动画后停在最后的状态（背景仍在缓动），
 * 点击 / 空格 / → 翻到下一页，← 上一页，Esc 退出。
 */
export function Presenter({ doc, start, onExit }: { doc: Presentation; start: number; onExit: () => void }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [index, setIndex] = useState(start);
  const [hint, setHint] = useState(true);
  const st = useRef({ index: start, t0: 0, leaving: 0, target: start, loaded: false });

  useEffect(() => {
    const engine = new Engine(canvasRef.current!, 1920, 1080);
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      engine.setSize(Math.round(window.innerWidth * dpr), Math.round(window.innerHeight * dpr));
    };
    resize();
    window.addEventListener('resize', resize);
    rootRef.current?.requestFullscreen?.().catch(() => {});

    const s = st.current;
    const show = async (i: number) => {
      s.loaded = false;
      await engine.load(doc.slides[i], doc.theme);
      s.index = i; s.t0 = performance.now(); s.leaving = 0; s.loaded = true;
      setIndex(i);
    };
    show(start);

    const go = (d: number) => {
      const next = s.index + d;
      if (next < 0) return;
      if (next >= doc.slides.length) { exit(); return; }
      if (!s.leaving) { s.target = next; s.leaving = performance.now(); }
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

    let raf = 0;
    const loop = (now: number) => {
      if (s.loaded) {
        const t = (now - s.t0) / 1000;
        let fade = fadeAt(t, Infinity, false);
        if (s.leaving) {
          const k = (now - s.leaving) / 1000 / OUT;
          fade *= Math.max(0, 1 - k);
          if (k >= 1) { s.leaving = 0; show(s.target); }
        }
        engine.render(t, fade);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(hintTimer);
      window.removeEventListener('resize', resize);
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('fullscreenchange', onFs);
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
