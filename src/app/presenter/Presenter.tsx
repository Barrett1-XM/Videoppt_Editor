import { useEffect, useMemo, useRef, useState } from 'react';
import { Engine } from '../../engine';
import type { Presentation } from '../../core/model/types';
import { Show, turnKey } from './show';
import { deckAspect } from '../../core/layout/aspect';
import { Icon } from '../ui/Icon';
import { ShowTools, handleToolKey } from './showTools';
import { InkLayer } from './InkLayer';
import { JumpBadge, ShowOverview, ShowToolButtons, useShowTools } from './ShowControls';

/** 鼠标停下这么久后，浮动工具条和鼠标指针隐藏（毫秒） */
const IDLE_HIDE_MS = 2500;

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
 * 放映模式（观众画面）：全屏，点击 / 空格 / → 下一步（有点击动画先播点击动画，播完了翻页），← 上一步，Esc 退出。
 * 翻页时播放这一页设置的转场。动一下鼠标，左下角出现工具条：激光笔、画笔、黑屏、所有页面（快捷键见 showTools.ts）。
 * 放映的进度在 Show 里；演讲者视图（PresenterConsole）用同一个 Show，只是多了观众窗口和备注。
 */
export function Presenter({ doc, start, onExit }: { doc: Presentation; start: number; onExit: () => void }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const showRef = useRef<Show | null>(null);
  const tools = useShowTools(useMemo(() => new ShowTools(), []));
  const [index, setIndex] = useState(start);
  const [hint, setHint] = useState(true);
  const [idle, setIdle] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current!;
    const engine = new Engine(canvas, 1920, 1080, { media: { mode: 'live', audio: true } });
    const resize = () => fitEngine(engine, canvas, deckAspect(doc));
    resize();
    window.addEventListener('resize', resize);
    rootRef.current?.requestFullscreen?.().catch(() => {});

    const show = new Show(doc, start);
    showRef.current = show;
    let shown = start;
    show.onChange((i) => {
      // 翻页时擦掉画的线（点击动画的一步不擦）
      if (i !== shown) tools.clearInk();
      shown = i;
      setIndex(i);
    });
    void show.begin([engine]);
    const ink = new InkLayer(canvas, tools, true);

    const exit = () => { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); onExit(); };
    const go = (d: 1 | -1) => { if (!show.go(d)) exit(); };
    const nav = { count: show.count, goTo: (i: number) => show.goTo(i) };
    const onKey = (e: KeyboardEvent) => {
      const d = turnKey(e);
      if (handleToolKey(e, tools, nav, !!d)) e.preventDefault();
      else if (d) { e.preventDefault(); go(d); }
      else if (e.key === 'Escape') exit();
    };
    const onFs = () => { if (!document.fullscreenElement) onExit(); };
    const click = (e: MouseEvent) => {
      if (tools.blank) return tools.unblank();
      go(e.clientX < window.innerWidth * 0.2 ? -1 : 1);
    };
    window.addEventListener('keydown', onKey);
    document.addEventListener('fullscreenchange', onFs);
    canvas.addEventListener('click', click);
    const hintTimer = setTimeout(() => setHint(false), 3500);
    // 鼠标一动就显示工具条和指针，停一会儿再藏起来
    let idleTimer = 0;
    const wake = () => {
      setIdle(false);
      window.clearTimeout(idleTimer);
      idleTimer = window.setTimeout(() => setIdle(true), IDLE_HIDE_MS);
    };
    window.addEventListener('pointermove', wake);
    wake();

    let raf = 0;
    const loop = (now: number) => {
      show.render(now);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(hintTimer);
      window.clearTimeout(idleTimer);
      window.removeEventListener('resize', resize);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointermove', wake);
      document.removeEventListener('fullscreenchange', onFs);
      canvas.removeEventListener('click', click);
      ink.dispose();
      show.stop();
      showRef.current = null;
      engine.dispose();
    };
  }, []);

  const go = (d: 1 | -1) => {
    const show = showRef.current;
    if (show && !show.go(d)) onExit();
  };

  return (
    <div className={'presenter' + (idle && tools.tool === 'none' ? ' idle' : '')} ref={rootRef}>
      <canvas ref={canvasRef} />
      <div className={'presenter-hint' + (hint ? '' : ' hide')}>
        点击或按 → 下一步 · ← 返回 · L 激光笔 · P 画笔 · B 黑屏 · Esc 退出 &nbsp; {index + 1} / {doc.slides.length}
      </div>
      <div className={'show-toolbar' + (idle ? ' hide' : '')} role="toolbar" aria-label="放映工具" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="show-tool" title="上一步（←）" aria-label="上一步" onClick={() => go(-1)}><Icon name="chevronLeft" size={18} /></button>
        <button type="button" className="show-tool" title="下一步（→）" aria-label="下一步" onClick={() => go(1)}><Icon name="chevronRight" size={18} /></button>
        <span className="show-toolbar-sep" />
        <ShowToolButtons tools={tools} className="show-tool" />
        <span className="show-toolbar-page">{index + 1} / {doc.slides.length}</span>
      </div>
      <JumpBadge tools={tools} count={doc.slides.length} />
      <ShowOverview doc={doc} tools={tools} current={index} onPick={(i) => showRef.current?.goTo(i)} />
    </div>
  );
}
