import type { Engine } from '../../engine';
import type { Presentation, Slide, TransitionSpec } from '../../core/model/types';
import { MORPH_TRANSITION, morphEntry } from '../../core/morph';
import { fadeAt, manualEntryTime, planManualTransition, type FramePlan } from '../../core/timeline';
import { styledSlide } from '../../core/templates';
import { transitionForLevel } from '../../core/motion';
import { deckChrome, type ChromeLookup } from '../../core/footer';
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

/** 放映状态有变化时通知界面（翻到了哪一页） */
export type ShowListener = (index: number) => void;

/**
 * 一场放映的进度：现在是哪一页、这一页播了多久、是否正在翻页（转场）、背景音乐。
 *
 * 放映画面可以同时画在几个画布上（观众窗口和演讲者视图里的"当前页"），每个画布一个引擎，
 * 每一帧用同一个画面计划，所以几处画面完全同步。翻页时所有引擎都准备好下一页，转场才开始。
 *
 * 每一页播完入场动画后停在最后的状态（背景仍在缓动），等演讲的人翻页。第一页从黑场淡入。
 */
export class Show {
  readonly slides: Slide[];
  /** 每一页的页码、页脚、Logo */
  private readonly chrome: ChromeLookup;
  private engines: Engine[] = [];
  private index: number;
  /** 当前页开始播放的时刻（performance.now） */
  private t0 = 0;
  private turn: Turn | null = null;
  private loaded = false;
  /** 还在开场的第一页（从黑场淡入） */
  private opening = true;
  private readonly music = new MusicPlayer();
  private readonly listeners = new Set<ShowListener>();

  constructor(private readonly doc: Presentation, start: number) {
    this.slides = doc.slides.map((s) => styledSlide(doc, s));
    this.chrome = deckChrome(doc);
    this.index = Math.max(0, Math.min(this.slides.length - 1, start));
  }

  get current() { return this.index; }
  get count() { return this.slides.length; }

  onChange(fn: ShowListener) {
    this.listeners.add(fn);
    return () => { this.listeners.delete(fn); };
  }

  /** 开始放映：准备第一页，准备好以后开始计时、播放背景音乐 */
  async begin(engines: Engine[]) {
    this.engines = [...engines];
    await Promise.all(this.engines.map((e) => e.prepare(this.single(this.index, 0), this.doc.theme, this.chrome)));
    this.t0 = performance.now();
    this.loaded = true;
    if (this.doc.music) this.music.play(this.doc.music).catch(() => {}); // 音乐出错不影响放映
  }

  /**
   * 放映途中加一个画布（例如演讲者后来才打开观众窗口）：先把它准备成当前的画面，再加入每帧的渲染。
   * 正在翻页时按转场的计划准备。
   */
  async attach(engine: Engine) {
    const plan = this.turn ? planManualTransition(this.turn.from, this.turn.fromT, this.turn.to, 0, this.turn.spec)! : this.single(this.index, 0);
    await engine.prepare(plan, this.doc.theme, this.chrome);
    if (!this.engines.includes(engine)) this.engines.push(engine);
  }

  detach(engine: Engine) {
    this.engines = this.engines.filter((e) => e !== engine);
  }

  /** 翻页：d = 1 下一页，-1 上一页。返回 false 表示已经是最后一页之后（调用方结束放映） */
  go(d: 1 | -1): boolean {
    const next = this.index + d;
    if (next < 0) return true;
    if (next >= this.slides.length) return false;
    if (this.turn || !this.loaded) return true;
    const now = performance.now();
    // 往后翻用下一页的转场；往回翻倒放离开这一页时的转场
    const set = d > 0 ? this.slides[next].transition : this.slides[this.index].transition;
    const spec = transitionForLevel(set, this.doc.theme.motion);
    // 往回翻用平滑转场时，回到的那一页也按"移过来"处理（配上对的元素不再播入场动画）
    const to = d < 0 && spec?.preset === MORPH_TRANSITION ? morphEntry(this.slides[this.index], this.slides[next]) : this.slides[next];
    const turn: Turn = { from: this.slides[this.index], fromT: (now - this.t0) / 1000, to, toIndex: next, spec, start: 0 };
    this.turn = turn;
    const plan = planManualTransition(turn.from, turn.fromT, turn.to, 0, spec)!;
    void Promise.all(this.engines.map((e) => e.prepare(plan, this.doc.theme, this.chrome))).then(() => {
      // 准备场景期间上一页一直在播，转场从它此刻的画面接上
      const ready = performance.now();
      turn.fromT += (ready - now) / 1000;
      turn.start = ready;
    });
    return true;
  }

  /** 画一帧（每个引擎都画同一个画面计划） */
  render(now: number) {
    if (!this.loaded) return;
    const plan = this.framePlan(now);
    for (const e of this.engines) e.renderPlan(plan);
  }

  stop() {
    this.music.stop();
    this.engines = [];
    this.listeners.clear();
  }

  private single(i: number, t: number, fade = 1): FramePlan {
    return { main: { slide: this.slides[i], t, fade } };
  }

  private framePlan(now: number): FramePlan {
    const turn = this.turn;
    if (turn && turn.start) {
      const elapsed = (now - turn.start) / 1000;
      const plan = planManualTransition(turn.from, turn.fromT, turn.to, elapsed, turn.spec);
      if (plan) return plan;
      // 转场结束：下一页成为当前页，接着转场里已经播过的时间继续
      this.index = turn.toIndex;
      this.t0 = now - manualEntryTime(turn.spec, elapsed) * 1000;
      this.opening = false;
      this.turn = null;
      this.listeners.forEach((l) => l(this.index));
    }
    const t = (now - this.t0) / 1000;
    // 第一页开场从黑场淡入；之后每页停在最后的画面等翻页，不淡出
    return this.single(this.index, t, this.opening ? fadeAt(t, Infinity, false) : 1);
  }
}

/** 翻页的按键：→ ↓ 空格 PageDown Enter 下一页，← ↑ PageUp 上一页（翻页笔发的也是这些键） */
export function turnKey(e: KeyboardEvent): 1 | -1 | 0 {
  if (['ArrowRight', 'ArrowDown', ' ', 'PageDown', 'Enter'].includes(e.key)) return 1;
  if (['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace'].includes(e.key)) return -1;
  return 0;
}
