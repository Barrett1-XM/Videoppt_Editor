import type { BezierCurve, Build, BuildKind, Slide } from '../model/types';
import { hasItem } from '../objects/items';
import { buildKindInfo, findBuildPreset } from './catalog';

/**
 * 点击动画的排程（纯函数）。
 *
 * 序列按"步"划分：每个"单击时"开始新的一步，第 k 次点击触发第 k 步；第一个"单击时"之前的项是第 0 步，
 * 翻到这一页就自动播。"与上一项同时"跟上一项同一时刻触发，"上一项之后"在上一项播完时触发，
 * 各自再加上自己的延迟。所有时间都是动画时间（页内秒 × 整体节奏，和入场动画、镜头一致）。
 *
 * 画面仍然是时间的纯函数：给定"每次点击发生在什么时候"，任何时刻的画面都确定，
 * 所以编辑预览、导出视频（自动点击）、放映（真实点击）用的是同一套计算。
 */

/** 点击动画怎么播 */
export type BuildPlayback =
  /** 不播：所有东西都在原位（编辑时的定格画面、缩略图、导出图片和 PDF） */
  | { mode: 'layout' }
  /** 自动按顺序点击（编辑预览、导出视频），见 autoClickTimes */
  | { mode: 'auto' }
  /** 放映：真实的点击时刻（页内秒），还没点的步不在数组里 */
  | { mode: 'clicks'; clicks: readonly number[] };

export const LAYOUT_PLAYBACK: BuildPlayback = Object.freeze({ mode: 'layout' });
export const AUTO_PLAYBACK: BuildPlayback = Object.freeze({ mode: 'auto' });

/** 排好时间的一项 */
export interface ScheduledBuild {
  build: Build;
  kind: BuildKind;
  preset: string;
  easing: string | BezierCurve;
  /** 属于第几步（0 = 翻页时自动播） */
  step: number;
  /** 开始时刻（动画时间）；还没点到的步是 Infinity */
  begin: number;
  duration: number;
}

/** 这一页现在真正有效的点击动画：去掉指向已不存在的东西的项（例如列表删掉了一条） */
export function activeBuilds(slide: Slide): Build[] {
  return slide.builds?.filter((b) => hasItem(slide, b.ref)) ?? [];
}

/** 需要点几下（"单击时"的项数） */
export const clickCount = (builds: readonly Build[]) => builds.reduce((n, b) => n + (b.start === 'click' ? 1 : 0), 0);

/** 一项的时长：自己设了就用自己的，否则按种类的默认值 */
export const buildDuration = (b: Build) => b.duration ?? buildKindInfo(b.kind).duration;

/**
 * 排程。clicks[k] 是第 k+1 次点击的时刻（动画时间），缺的当作还没点（Infinity）。
 */
export function scheduleBuilds(builds: readonly Build[], clicks: readonly number[]): ScheduledBuild[] {
  const out: ScheduledBuild[] = [];
  let step = 0;
  let trigger = 0;
  let prevTrigger = 0;
  let prevEnd = 0;
  for (const b of builds) {
    if (b.start === 'click') {
      step++;
      trigger = clicks[step - 1] ?? Infinity;
    } else if (b.start === 'with') {
      trigger = prevTrigger;
    } else {
      trigger = prevEnd;
    }
    const duration = buildDuration(b);
    const begin = trigger + (b.delay ?? 0);
    out.push({
      build: b,
      kind: b.kind,
      preset: b.preset,
      easing: b.easing ?? findBuildPreset(b.kind, b.preset)?.easing ?? 'soft',
      step,
      begin,
      duration,
    });
    prevTrigger = trigger;
    prevEnd = begin + duration;
  }
  return out;
}

/** 自动点击：第一次点击不早于这个时刻（让页面自己的入场先播完） */
export const AUTO_FIRST_CLICK = 1.2;
/** 自动点击：上一步播完后隔这么久点下一次 */
export const AUTO_CLICK_GAP = 0.5;

/** 一组排好的项里最晚的结束时刻（只算已经点到的） */
function lastEnd(items: readonly ScheduledBuild[], maxStep: number): number {
  let end = 0;
  for (const s of items) if (s.step <= maxStep && Number.isFinite(s.begin)) end = Math.max(end, s.begin + s.duration);
  return end;
}

/**
 * 自动点击的时刻（动画时间）：每一步在上一步播完后隔一会儿点，第一次不早于 AUTO_FIRST_CLICK。
 * 全部播完超过 hold（这一页的定格时刻）时，按比例把点击提前，保证导出的视频里每一步都看得到。
 */
export function autoClickTimes(builds: readonly Build[], hold: number): number[] {
  const n = clickCount(builds);
  const clicks: number[] = [];
  for (let k = 1; k <= n; k++) {
    const prev = lastEnd(scheduleBuilds(builds, clicks), k - 1);
    clicks.push(Math.max(k === 1 ? AUTO_FIRST_CLICK : 0, prev + (k === 1 ? 0 : AUTO_CLICK_GAP)));
  }
  if (!n) return clicks;
  const end = lastEnd(scheduleBuilds(builds, clicks), n);
  if (end <= hold) return clicks;
  // 放不下：最后一步本身要的时间不动，前面的点击按比例提前
  const last = clicks[n - 1];
  const tail = end - last;
  const f = last > 0 ? Math.max(0, hold - tail) / last : 0;
  return clicks.map((c) => c * f);
}

/** 自动点击时，全部点击动画播完的时刻（动画时间）；用来提示"这一页的时长不够" */
export function autoBuildsEnd(builds: readonly Build[], hold: number): number {
  return lastEnd(scheduleBuilds(builds, autoClickTimes(builds, hold)), Infinity);
}

/** 一个东西身上的点击动画 */
export interface BuildTrack {
  /** 它的第一个"出现/消失"是出现：那之前它不显示，页面自带的入场也不播 */
  hiddenAtStart: boolean;
  /** 按序列顺序 */
  events: ScheduledBuild[];
}

/** 按东西分组 */
export function buildTracks(scheduled: readonly ScheduledBuild[]): Map<string, BuildTrack> {
  const tracks = new Map<string, BuildTrack>();
  for (const s of scheduled) {
    let t = tracks.get(s.build.ref);
    if (!t) {
      t = { hiddenAtStart: s.kind === 'enter', events: [] };
      tracks.set(s.build.ref, t);
    } else if (!t.events.some((e) => e.kind !== 'emphasis') && s.kind !== 'emphasis') {
      t.hiddenAtStart = s.kind === 'enter';
    }
    t.events.push(s);
  }
  return tracks;
}

/** 某一项在时刻 t 的进度（还没缓动）：0 = 还没开始，1 = 播完 */
export function progressAt(s: ScheduledBuild, t: number): number {
  if (!(t >= s.begin)) return 0;
  return s.duration > 0 ? Math.min(1, (t - s.begin) / s.duration) : 1;
}

/** 一个东西在时刻 t 的状态：可见性由哪一项决定（出现或消失），以及正在起作用的强调 */
export interface TrackState {
  /** 决定可见性的那一项和它的进度；没有 = 照常显示（页面自带的入场照播） */
  visibility?: { event: ScheduledBuild; progress: number };
  /** 正在播或者播完仍然保持（放大、变暗）的强调 */
  emphasis: { event: ScheduledBuild; progress: number }[];
}

/**
 * 时刻 t 的状态。可见性看已经开始的最后一项出现/消失；一项都没开始时，如果第一项是出现，
 * 就停在那一项的起点（不显示）。强调：开始了的都算，播完不保持的除外。
 */
export function trackStateAt(track: BuildTrack, t: number): TrackState {
  let visibility: TrackState['visibility'];
  let firstVisibility: ScheduledBuild | undefined;
  const emphasis: TrackState['emphasis'] = [];
  for (const e of track.events) {
    if (e.kind === 'emphasis') {
      const p = progressAt(e, t);
      if (!(t >= e.begin)) continue;
      if (p >= 1 && !findBuildPreset('emphasis', e.preset)?.holds) continue;
      emphasis.push({ event: e, progress: p });
      continue;
    }
    firstVisibility ??= e;
    if (t >= e.begin && (!visibility || e.begin >= visibility.event.begin)) visibility = { event: e, progress: progressAt(e, t) };
  }
  if (!visibility && track.hiddenAtStart && firstVisibility) visibility = { event: firstVisibility, progress: 0 };
  return { visibility, emphasis };
}

/**
 * 一页在某种播放方式下各个东西的点击动画。hold 是定格时刻（动画时间），
 * pace 是整体节奏，用来把真实的点击时刻（页内秒）换算成动画时间。
 * layout 方式、或者这一页没有点击动画时返回空表。
 */
export function tracksFor(slide: Slide, playback: BuildPlayback, hold: number, pace: number): Map<string, BuildTrack> {
  const builds = activeBuilds(slide);
  if (!builds.length || playback.mode === 'layout') return new Map();
  const clicks = playback.mode === 'auto' ? autoClickTimes(builds, hold) : playback.clicks.map((c) => c * pace);
  return buildTracks(scheduleBuilds(builds, clicks));
}
