import { useEffect, useMemo, useRef, useState } from 'react';
import { Engine } from '../../engine';
import type { Build, Presentation, Slide } from '../../core/model/types';
import { buildKindInfo, findBuildPreset } from '../../core/builds';
import { slideItems } from '../../core/objects';
import { useThumbnails } from '../thumbnails/useThumbnails';
import { Icon } from '../ui/Icon';
import { Show, turnKey } from './show';
import { fitEngine } from './Presenter';
import { deckAspect } from '../../core/layout/aspect';
import { nextShownIndex } from '../../core/model/queries';
import { ShowTools, handleToolKey } from './showTools';
import { InkLayer } from './InkLayer';
import { JumpBadge, ShowOverview, ShowToolButtons, useShowTools } from './ShowControls';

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

/** 下一次点击要播的几项，写成一句话："出现：要点 2、要点 3" */
function describeStep(slide: Slide, step: readonly Build[]): string {
  const labels = new Map(slideItems(slide).map((i) => [i.ref, i.label]));
  const groups = new Map<string, string[]>();
  for (const b of step) {
    const verb = buildKindInfo(b.kind).verb;
    const what = `${labels.get(b.ref) ?? ''}${b.kind === 'emphasis' ? `（${findBuildPreset(b.kind, b.preset)?.label ?? ''}）` : ''}`;
    groups.set(verb, [...(groups.get(verb) ?? []), what]);
  }
  return [...groups].map(([verb, items]) => `${verb}：${items.join('、')}`).join('；');
}

/**
 * 演讲者视图：观众在另一个窗口（拖到投影仪或第二块屏幕上，双击全屏）看放映画面，
 * 演讲的人在这里看当前页、下一步（点击动画或下一页）、备注、计时和时钟，在这里翻页（键盘、翻页笔、按钮都行）。
 * 在这里的当前页上用激光笔、画笔，观众窗口里同步出现。浏览器拦截了弹出窗口时，这里照样可以用来排练。
 */
export function PresenterConsole({ doc, start, onExit }: { doc: Presentation; start: number; onExit: () => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const showRef = useRef<Show | null>(null);
  const openAudienceRef = useRef<() => void>(() => {});
  const tools = useShowTools(useMemo(() => new ShowTools(), []));
  const [index, setIndex] = useState(start);
  /** 当前页点到了第几步（变了要重新渲染"下一步"） */
  const [, setStep] = useState(0);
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
    const engine = new Engine(canvas, 1280, 720, { media: { mode: 'live' } });
    const resize = () => fitEngine(engine, canvas, ratio);
    const ro = new ResizeObserver(resize);
    ro.observe(canvas.parentElement!);
    resize();

    const show = new Show(doc, start);
    showRef.current = show;
    let shown = start;
    show.onChange((i) => {
      // 翻页时擦掉画的线（点击动画的一步不擦）
      if (i !== shown) tools.clearInk();
      shown = i;
      setIndex(i);
      setStep(show.step);
    });
    void show.begin([engine]);
    const ink = new InkLayer(canvas, tools, true);

    const go = (d: 1 | -1) => { if (!show.go(d)) onExit(); };
    const nav = { count: show.count, goTo: (i: number) => show.goTo(i) };
    const onKey = (e: KeyboardEvent) => {
      const d = turnKey(e);
      if (handleToolKey(e, tools, nav, !!d)) e.preventDefault();
      else if (d) { e.preventDefault(); go(d); }
      else if (e.key === 'Escape') onExit();
    };
    window.addEventListener('keydown', onKey);

    // ---- 观众窗口 ----
    let win: Window | null = null;
    let audienceEngine: Engine | null = null;
    let audienceInk: InkLayer | null = null;
    const closeAudience = () => {
      audienceInk?.dispose();
      audienceInk = null;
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
      const e = new Engine(c, 1280, 720, { media: { mode: 'live', audio: true } });
      audienceEngine = e;
      fitEngine(e, c, ratio, w);
      w.addEventListener('resize', () => fitEngine(e, c, ratio, w));
      w.addEventListener('keydown', onKey);
      // 观众窗口里单击翻页（黑屏时回到画面），双击全屏（拖到投影仪上以后双击一下就行）
      c.addEventListener('click', (ev) => (tools.blank ? tools.unblank() : go(ev.clientX < w.innerWidth * 0.2 ? -1 : 1)));
      audienceInk = new InkLayer(c, tools, false);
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
      ink.dispose();
      show.stop();
      showRef.current = null;
      engine.dispose();
    };
  }, []);

  const go = (d: 1 | -1) => { if (showRef.current && !showRef.current.go(d)) onExit(); };
  const slide = doc.slides[index];
  const next = doc.slides[nextShownIndex(doc, index, 1)];
  const show = showRef.current;
  const nextStep = show?.nextStep();
  const stepsLeft = show ? show.steps - show.step : 0;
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
            <button type="button" onClick={() => go(-1)} disabled={index === 0 && !show?.step}><Icon name="chevronLeft" size={16} />上一步</button>
            <span className="console-page">
              第 {index + 1} / {doc.slides.length} 页
              {show && show.steps > 0 && <span className="console-steps">点击 {show.step} / {show.steps}</span>}
            </span>
            <button type="button" className="primary" onClick={() => go(1)}>{stepsLeft > 0 ? '下一步' : next ? '下一页' : '结束'}<Icon name="chevronRight" size={16} /></button>
            <span className="console-tools" role="toolbar" aria-label="放映工具">
              <ShowToolButtons tools={tools} className="console-icon tool" />
            </span>
          </div>
        </section>
        <aside className="console-side">
          {nextStep && (
            <div className="console-step">
              <p className="console-label">下一次点击</p>
              <p className="console-step-text"><Icon name="click" size={16} />{describeStep(slide, nextStep)}</p>
            </div>
          )}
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
      <JumpBadge tools={tools} count={doc.slides.length} />
      <ShowOverview doc={doc} tools={tools} current={index} onPick={(i) => showRef.current?.goTo(i)} />
    </div>
  );
}
