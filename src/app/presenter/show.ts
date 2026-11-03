import type { Engine } from '../../engine';
import type { Build, Presentation, Slide, TransitionSpec } from '../../core/model/types';
import { activeBuilds, clickCount, type BuildPlayback } from '../../core/builds';
import { MORPH_TRANSITION, morphEntry } from '../../core/morph';
import { fadeAt, manualEntryTime, planManualTransition, type FramePlan } from '../../core/timeline';
import { styledSlide } from '../../core/templates';
import { transitionForLevel } from '../../core/motion';
import { deckChrome, type ChromeLookup } from '../../core/footer';
import { MusicPlayer } from '../../services/audio/soundtrack';
import { nextShownIndex } from '../../core/model/queries';

/** 一次翻页：从哪页、在页内第几秒离开，到哪页，用什么转场；两页各自点到了哪一步 */
interface Turn {
  from: Slide;
  fromT: number;
  fromClicks: readonly number[];
  to: Slide;
  toIndex: number;
  toClicks: readonly number[];
  spec: TransitionSpec | undefined;
  /** 转场开始的时刻（performance.now），场景准备好之前为 0 */
  start: number;
}

/** 放映状态有变化时通知界面（翻到了哪一页、点到了哪一步） */
export type ShowListener = (index: number) => void;

/** 往回翻到上一页时，那一页的点击动画当作早就点完了（页内秒，远早于翻页） */
const ALREADY_CLICKED = -100;

const clicksOf = (clicks: readonly number[]): BuildPlayback => ({ mode: 'clicks', clicks });

/**
 * 一场放映的进度：现在是哪一页、这一页播了多久、是否正在翻页（转场）、背景音乐。
 *
 * 放映画面可以同时画在几个画布上（观众窗口和演讲者视图里的"当前页"），每个画布一个引擎，
 * 每一帧用同一个画面计划，所以几处画面完全同步。翻页时所有引擎都准备好下一页，转场才开始。
 *
 * 每一页播完入场动画后停在最后的状态（背景仍在缓动），等演讲的人翻页。第一页从黑场淡入。
 * 有点击动画的页面（core/builds），"下一页"先一步一步播点击动画，播完了才翻页；"上一页"先撤回一步。
 */
export class Show {
  readonly slides: Slide[];
  /** 每一页的页码、页脚、Logo */
  private readonly chrome: ChromeLookup;
  private engines: Engine[] = [];
  private index: number;
  /** 当前页开始播放的时刻（performance.now） */
  private t0 = 0;
  /** 当前页每次点击的时刻（页内秒），还没点的步不在里面 */
  private clicks: number[] = [];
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
  /** 当前页点到了第几步 / 一共几步 */
  get step() { return this.clicks.length; }
  get steps() { return this.stepsOf(this.index); }

  private stepsOf(i: number) {
    return clickCount(activeBuilds(this.slides[i]));
  }

  /** 当前页下一次点击会播的那一步（演讲者视图显示"下一步"）；点完了返回 null */
  nextStep(): Build[] | null {
    const builds = activeBuilds(this.slides[this.index]);
    let step = 0;
    const out: Build[] = [];
    for (const b of builds) {
      if (b.start === 'click') step++;
      if (step === this.clicks.length + 1) out.push(b);
    }
    return out.length ? out : null;
  }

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
    const plan = this.turn ? this.turnPlan(this.turn, 0)! : this.single(this.index, 0);
    await engine.prepare(plan, this.doc.theme, this.chrome);
    if (!this.engines.includes(engine)) this.engines.push(engine);
  }

  detach(engine: Engine) {
    this.engines = this.engines.filter((e) => e !== engine);
  }

  /**
   * 前进或后退一下：d = 1 先播下一步点击动画，没有了再翻到下一页；-1 先撤回一步，没有了再回到上一页。
   * 返回 false 表示已经是最后一页之后（调用方结束放映）。
   */
  go(d: 1 | -1): boolean {
    if (this.turn || !this.loaded) return true;
    const now = performance.now();
    if (d > 0 && this.clicks.length < this.steps) {
      this.clicks = [...this.clicks, (now - this.t0) / 1000];
      this.notify();
      return true;
    }
    if (d < 0 && this.clicks.length) {
      this.clicks = this.clicks.slice(0, -1);
      this.notify();
      return true;
    }
    // 隐藏的页跳过（直接输入页码、在总览里点，还是可以去到隐藏的页）
    const next = nextShownIndex(this.doc, this.index, d);
    if (next < 0) return d < 0;
    this.turnTo(next, now);
    return true;
  }

  /**
   * 直接跳到第 i 页（页码跳转、页面总览）。往后跳从头开始，往回跳停在点完的样子，和一页页翻过去一样。
   */
  goTo(i: number) {
    if (this.turn || !this.loaded || i === this.index || i < 0 || i >= this.slides.length) return;
    this.turnTo(i, performance.now());
  }

  private turnTo(next: number, now: number) {
    const back = next < this.index;
    // 往后翻用下一页的转场；往回翻倒放离开这一页时的转场
    const set = back ? this.slides[this.index].transition : this.slides[next].transition;
    const spec = transitionForLevel(set, this.doc.theme.motion);
    // 往回翻用平滑转场时，回到的那一页也按"移过来"处理（配上对的元素不再播入场动画）
    const to = back && spec?.preset === MORPH_TRANSITION ? morphEntry(this.slides[this.index], this.slides[next]) : this.slides[next];
    const toClicks = back ? Array<number>(this.stepsOf(next)).fill(ALREADY_CLICKED) : [];
    const turn: Turn = {
      from: this.slides[this.index], fromT: (now - this.t0) / 1000, fromClicks: this.clicks,
      to, toIndex: next, toClicks, spec, start: 0,
    };
    this.turn = turn;
    const plan = this.turnPlan(turn, 0)!;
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
    return { main: { slide: this.slides[i], t, fade, builds: clicksOf(this.clicks) } };
  }

  private turnPlan(turn: Turn, elapsed: number): FramePlan | null {
    return planManualTransition(turn.from, turn.fromT, turn.to, elapsed, turn.spec, { from: clicksOf(turn.fromClicks), to: clicksOf(turn.toClicks) });
  }

  private notify() {
    this.listeners.forEach((l) => l(this.index));
  }

  private framePlan(now: number): FramePlan {
    const turn = this.turn;
    if (turn && turn.start) {
      const elapsed = (now - turn.start) / 1000;
      const plan = this.turnPlan(turn, elapsed);
      if (plan) return plan;
      // 转场结束：下一页成为当前页，接着转场里已经播过的时间继续
      this.index = turn.toIndex;
      this.t0 = now - manualEntryTime(turn.spec, elapsed) * 1000;
      this.clicks = [...turn.toClicks];
      this.opening = false;
      this.turn = null;
      this.notify();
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
