import { useEffect, useRef, useState } from 'react';
import { Engine } from '../../engine';
import type { Presentation } from '../../core/model/types';
import { useThumbnails } from '../thumbnails/useThumbnails';
import { Icon } from '../ui/Icon';
import { Show, turnKey } from './show';
import { fitEngine } from './Presenter';
import { deckAspect } from '../../core/layout/aspect';

/** 观众窗口的状态：开着；被浏览器拦截了；被关掉了 */
type Audience = 'open' | 'blocked' | 'closed';

const NOTES_SIZES = [16, 18, 21, 24, 28, 32, 38];
const NOTES_SIZE_KEY = 'videoppt.notesSize';
const readNotesSize = () => {
  try { const v = Number(localStorage.getItem(NOTES_SIZE_KEY)); return NOTES_SIZES.includes(v) ? v : 21; } catch { return 21; }
};
const writeNotesSize = (v: number) => { try { localStorage.setItem(NOTES_SIZE_KEY, String(v)); } catch { /* 忽略 */ } };

/** 秒数 → "mm:ss"（超过一小时 "h:mm:ss"） */
export function formatElapsed(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const pad = (n: number) => String(n).padStart(2, '0');
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${pad(m)}:${pad(s % 60)}`;
}

/** 放映计时：可以暂停、清零。只在界面上，不影响放映 */
function useStopwatch() {
  const [, tick] = useState(0);
  const run = useRef({ since: performance.now(), banked: 0, paused: false });
  useEffect(() => {
    const id = window.setInterval(() => tick((n) => n + 1), 500);
    return () => window.clearInterval(id);
  }, []);
  const r = run.current;
  const seconds = (r.banked + (r.paused ? 0 : performance.now() - r.since)) / 1000;
  return {
    seconds,
    paused: r.paused,
    toggle() {
      if (r.paused) r.since = performance.now();
      else r.banked += performance.now() - r.since;
      r.paused = !r.paused;
      tick((n) => n + 1);
    },
    reset() {
      r.banked = 0;
      r.since = performance.now();
      tick((n) => n + 1);
    },
  };
}

/**
 * 演讲者视图：观众在另一个窗口（拖到投影仪或第二块屏幕上，双击全屏）看放映画面，
 * 演讲的人在这里看当前页、下一页、备注、计时和时钟，在这里翻页（键盘、翻页笔、按钮都行）。
 * 浏览器拦截了弹出窗口时，这里照样可以用来排练。
 */
export function PresenterConsole({ doc, start, onExit }: { doc: Presentation; start: number; onExit: () => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const showRef = useRef<Show | null>(null);
  const openAudienceRef = useRef<() => void>(() => {});
  const [index, setIndex] = useState(start);
  const [audience, setAudience] = useState<Audience>('open');
  const [notesSize, setNotesSize] = useState(readNotesSize);
  const [clock, setClock] = useState(() => new Date());
  const watch = useStopwatch();
  const thumbs = useThumbnails(doc);

  useEffect(() => {
    const id = window.setInterval(() => setClock(new Date()), 10_000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current!;
    const ratio = deckAspect(doc);
    const engine = new Engine(canvas, 1280, 720);
    const resize = () => fitEngine(engine, canvas, ratio);
    const ro = new ResizeObserver(resize);
    ro.observe(canvas.parentElement!);
    resize();

    const show = new Show(doc, start);
    showRef.current = show;
    show.onChange(setIndex);
    void show.begin([engine]);

    const go = (d: 1 | -1) => { if (!show.go(d)) onExit(); };
    const onKey = (e: KeyboardEvent) => {
      const d = turnKey(e);
      if (d) { e.preventDefault(); go(d); }
      else if (e.key === 'Escape') onExit();
    };
    window.addEventListener('keydown', onKey);

    // ---- 观众窗口 ----
    let win: Window | null = null;
    let audienceEngine: Engine | null = null;
    const closeAudience = () => {
      if (audienceEngine) { show.detach(audienceEngine); audienceEngine.dispose(); audienceEngine = null; }
    };
    const openAudience = () => {
      if (win && !win.closed) { win.focus(); return; }
      win = window.open('', 'videoppt-audience', 'popup=yes,width=1280,height=720');
      if (!win) { setAudience('blocked'); return; }
      const w = win, d = w.document;
      d.title = `${doc.title} · 放映`;
      d.body.replaceChildren();
      const style = d.createElement('style');
      style.textContent = 'html,body{margin:0;height:100%;background:#000;overflow:hidden}body{display:grid;place-items:center}canvas{display:block;cursor:pointer}';
      d.head.append(style);
      const c = d.createElement('canvas');
      d.body.append(c);
      const e = new Engine(c, 1280, 720);
      audienceEngine = e;
      fitEngine(e, c, ratio, w);
      w.addEventListener('resize', () => fitEngine(e, c, ratio, w));
      w.addEventListener('keydown', onKey);
      // 观众窗口里单击翻页，双击全屏（拖到投影仪上以后双击一下就行）
      c.addEventListener('click', (ev) => go(ev.clientX < w.innerWidth * 0.2 ? -1 : 1));
      c.addEventListener('dblclick', () => { d.documentElement.requestFullscreen?.().catch(() => {}); });
      w.addEventListener('pagehide', () => { closeAudience(); setAudience('closed'); });
      setAudience('open');
      void show.attach(e);
    };
    openAudienceRef.current = openAudience;
    openAudience();

    let raf = 0;
    const loop = (now: number) => {
      show.render(now);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener('keydown', onKey);
      closeAudience();
      win?.close();
      show.stop();
      showRef.current = null;
      engine.dispose();
    };
  }, []);

  const go = (d: 1 | -1) => { if (showRef.current && !showRef.current.go(d)) onExit(); };
  const slide = doc.slides[index];
  const next = doc.slides[index + 1];
  const resize = (step: 1 | -1) => {
    const i = Math.max(0, Math.min(NOTES_SIZES.length - 1, NOTES_SIZES.indexOf(notesSize) + step));
    setNotesSize(NOTES_SIZES[i]);
    writeNotesSize(NOTES_SIZES[i]);
  };

  return (
    <div className="console" role="dialog" aria-label="演讲者视图">
      <header className="console-bar">
        <span className="console-title">{doc.title}</span>
        <span className="console-timer" title="放映用时">
          <span className={'console-time' + (watch.paused ? ' paused' : '')}>{formatElapsed(watch.seconds)}</span>
          <button type="button" className="console-icon" aria-label={watch.paused ? '继续计时' : '暂停计时'} title={watch.paused ? '继续计时' : '暂停计时'}
            onClick={watch.toggle}>
            <Icon name={watch.paused ? 'play' : 'pause'} size={14} />
          </button>
          <button type="button" className="console-icon" aria-label="计时清零" title="计时清零" onClick={watch.reset}>
            <Icon name="reset" size={14} />
          </button>
        </span>
        <span className="console-clock">{clock.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })}</span>
        <button type="button" className="console-end" onClick={onExit}>结束放映</button>
      </header>

      {audience !== 'open' && (
        <div className="console-banner" role="status">
          {audience === 'blocked'
            ? '浏览器拦截了观众窗口。允许这个网站弹出窗口后，点右边重新打开；现在可以先在这里排练。'
            : '观众窗口已经关掉了。'}
          <button type="button" onClick={() => openAudienceRef.current()}>打开观众窗口</button>
        </div>
      )}

      <div className="console-main">
        <section className="console-current">
          <div className="console-screen"><canvas ref={canvasRef} /></div>
          <div className="console-nav">
            <button type="button" onClick={() => go(-1)} disabled={index === 0}><Icon name="chevronLeft" size={16} />上一页</button>
            <span className="console-page">第 {index + 1} / {doc.slides.length} 页</span>
            <button type="button" className="primary" onClick={() => go(1)}>{next ? '下一页' : '结束'}<Icon name="chevronRight" size={16} /></button>
          </div>
        </section>
        <aside className="console-side">
          <div className="console-next">
            <p className="console-label">下一页</p>
            {next
              ? (thumbs[next.id] ? <img src={thumbs[next.id]} alt={`第 ${index + 2} 页`} /> : <div className="console-thumb-empty" />)
              : <div className="console-thumb-empty">最后一页了</div>}
          </div>
          <div className="console-notes">
            <div className="console-notes-head">
              <p className="console-label">备注</p>
              <button type="button" className="console-icon" aria-label="备注字小一点" title="字小一点" onClick={() => resize(-1)}>A-</button>
              <button type="button" className="console-icon" aria-label="备注字大一点" title="字大一点" onClick={() => resize(1)}>A+</button>
            </div>
            <div className="console-notes-body" style={{ fontSize: notesSize }}>
              {slide.notes ?? <span className="console-muted">这一页没有备注。在编辑器画布下面的"演讲备注"里写。</span>}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
