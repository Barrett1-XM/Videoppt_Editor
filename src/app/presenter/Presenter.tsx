import { useEffect, useRef, useState } from 'react';
import { Engine } from '../../engine';
import type { Presentation } from '../../core/model/types';
import { Show, turnKey } from './show';
import { deckAspect } from '../../core/layout/aspect';

/** 放映画面按显示器的像素画，但最多 2 倍（再高看不出区别，只会更卡） */
export const MAX_DPR = 2;

/**
 * 把放映画布按演示的画面比例放进它的容器（多出来的地方是黑边，和 PowerPoint 一样），
 * 再让引擎按画布在屏幕上的大小渲染。
 */
export function fitEngine(engine: Engine, canvas: HTMLCanvasElement, ratio: number, win: Window = window) {
  const box = canvas.parentElement;
  if (!box) return;
  const w = Math.max(1, Math.min(box.clientWidth, box.clientHeight * ratio));
  const h = w / ratio;
  canvas.style.width = `${w}px`;
  canvas.style.height = `${h}px`;
  const dpr = Math.min(win.devicePixelRatio || 1, MAX_DPR);
  engine.setSize(Math.max(1, Math.round(w * dpr)), Math.max(1, Math.round(h * dpr)));
}

/**
 * 放映模式（观众画面）：全屏，点击 / 空格 / → 翻到下一页，← 上一页，Esc 退出。翻页时播放这一页设置的转场。
 * 放映的进度在 Show 里；演讲者视图（PresenterConsole）用同一个 Show，只是多了观众窗口和备注。
 */
export function Presenter({ doc, start, onExit }: { doc: Presentation; start: number; onExit: () => void }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [index, setIndex] = useState(start);
  const [hint, setHint] = useState(true);

  useEffect(() => {
    const canvas = canvasRef.current!;
    const engine = new Engine(canvas, 1920, 1080);
    const resize = () => fitEngine(engine, canvas, deckAspect(doc));
    resize();
    window.addEventListener('resize', resize);
    rootRef.current?.requestFullscreen?.().catch(() => {});

    const show = new Show(doc, start);
    show.onChange(setIndex);
    void show.begin([engine]);

    const exit = () => { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); onExit(); };
    const go = (d: 1 | -1) => { if (!show.go(d)) exit(); };
    const onKey = (e: KeyboardEvent) => {
      const d = turnKey(e);
      if (d) { e.preventDefault(); go(d); }
      else if (e.key === 'Escape') exit();
    };
    const onFs = () => { if (!document.fullscreenElement) onExit(); };
    const click = (e: MouseEvent) => go(e.clientX < window.innerWidth * 0.2 ? -1 : 1);
    window.addEventListener('keydown', onKey);
    document.addEventListener('fullscreenchange', onFs);
    canvas.addEventListener('click', click);
    const hintTimer = setTimeout(() => setHint(false), 3500);

    let raf = 0;
    const loop = (now: number) => {
      show.render(now);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(hintTimer);
      window.removeEventListener('resize', resize);
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('fullscreenchange', onFs);
      canvas.removeEventListener('click', click);
      show.stop();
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
