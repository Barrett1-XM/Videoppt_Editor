import type { Presentation, Slide, TransitionSpec } from '../model/types';
import { BLACK_TRANSITION, resolveTransition } from '../transitions/catalog';
import { styledSlide } from '../templates/resolve';
import { locateTime } from '../model/queries';
import { transitionForLevel } from '../motion/intensity';
import { MORPH_TRANSITION, matchObjects, type MorphPair } from '../morph/morph';
import { AUTO_PLAYBACK, type BuildPlayback } from '../builds/schedule';

/**
 * 画面计划：某一时刻屏幕上应该画什么——哪一页、页内第几秒、亮度多少，
 * 以及是否正在和上一页做转场。纯函数，编辑预览、导出、放映都按它画，保证三处一致。
 */

/** 没有指定时长时，最后一页结尾淡出的时长（秒） */
export const FADE = 0.5;

const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);

/** 一页在时间 t 的亮度系数（黑场淡入淡出）。outro=false 时（放映中等待翻页）不淡出 */
export function fadeAt(t: number, duration: number, outro = true, fadeIn = FADE, fadeOut = FADE) {
  const fin = fadeIn > 0 ? clamp01(t / fadeIn) : 1;
  const fout = outro ? (fadeOut > 0 ? clamp01((duration - t) / fadeOut) : 1) : 1;
  return Math.min(fin, fout);
}

export interface LayerPlan {
  /** 已经套用模板风格的页面 */
  slide: Slide;
  /** 页内时间（秒） */
  t: number;
  /** 亮度 0～1 */
  fade: number;
  /** 点击动画怎么播（见 core/builds/schedule.ts） */
  builds: BuildPlayback;
}

export interface FramePlan {
  main: LayerPlan;
  /** 转场中：上一页 */
  from?: LayerPlan;
  /** 转场中：方式和进度；平滑转场还有两页之间配上对的元素 */
  transition?: { preset: string; progress: number; pairs?: MorphPair[] };
}

function transitionPlan(preset: string, progress: number, from: Slide, to: Slide): NonNullable<FramePlan['transition']> {
  return preset === MORPH_TRANSITION ? { preset, progress, pairs: matchObjects(from.objects, to.objects) } : { preset, progress };
}

/**
 * 第 index 页、页内时间 t 的画面（导出和编辑预览用：页与页按文档顺序衔接）。
 * builds：点击动画怎么播。缺省自动按顺序点击（预览、导出视频）；缩略图、导出图片和编辑时的定格画面传 layout。
 */
export function planSlideFrame(doc: Presentation, index: number, t: number, builds: BuildPlayback = AUTO_PLAYBACK): FramePlan {
  const at = (i: number) => (i >= 0 && i < doc.slides.length ? styledSlide(doc, doc.slides[i]) : undefined);
  const cur = at(index)!;
  const prev = at(index - 1);
  const next = at(index + 1);
  // 动效强度可能换掉页面上设置的转场（例如"静态"统一用短叠化）
  const level = doc.theme.motion;
  const incoming = resolveTransition(transitionForLevel(cur.transition, level));
  const outgoing = next ? resolveTransition(transitionForLevel(next.transition, level)) : undefined;
  // 黑场：自己淡入；其他转场：开头和上一页交叠，不淡入
  const overlap = !!prev && incoming.preset !== BLACK_TRANSITION;
  // 下一页用黑场时这一页结尾淡出，否则由下一页的转场接走
  const fadeOut = !outgoing ? FADE : outgoing.preset === BLACK_TRANSITION ? outgoing.duration : 0;
  // 淡入：交叠时不淡入；黑场按它的时长；第一页设了其他转场（前面没有页可接）按默认时长
  const fadeIn = overlap ? 0 : incoming.preset === BLACK_TRANSITION ? incoming.duration : FADE;
  const main: LayerPlan = { slide: cur, t, fade: fadeAt(t, cur.duration, true, fadeIn, fadeOut), builds };
  if (!overlap || t >= incoming.duration) return { main };
  return {
    main,
    from: { slide: prev!, t: prev!.duration + t, fade: 1, builds },
    transition: transitionPlan(incoming.preset, clamp01(t / incoming.duration), prev!, cur),
  };
}

/** 整份演示在全局时间 t 的画面（点击动画自动点击）；超出总时长返回 null */
export function planDeckFrame(doc: Presentation, t: number): FramePlan | null {
  const at = locateTime(doc, t);
  return at ? planSlideFrame(doc, at.index, at.local) : null;
}

/**
 * 放映时手动翻页的转场画面：上一页停在 fromT 继续播，下一页从头开始。
 * spec 是实际要用的转场（调用方已经按动效强度换过，见 transitionForLevel）。
 * 黑场在放映里也做成转场（先暗下去再亮起来），总时长是两倍，下一页在亮起来时才开始播。
 * builds 是两页各自的点击情况：上一页保持翻页前的样子，下一页一般还没点过。
 * 返回 null 表示转场已结束。
 */
export function planManualTransition(
  from: Slide, fromT: number, to: Slide, elapsed: number, spec: TransitionSpec | undefined,
  builds: { from: BuildPlayback; to: BuildPlayback } = { from: AUTO_PLAYBACK, to: AUTO_PLAYBACK },
): FramePlan | null {
  const tr = resolveTransition(spec);
  const black = tr.preset === BLACK_TRANSITION;
  const total = black ? tr.duration * 2 : tr.duration;
  if (elapsed >= total) return null;
  return {
    main: { slide: to, t: manualEntryTime(spec, elapsed), fade: 1, builds: builds.to },
    from: { slide: from, t: fromT + elapsed, fade: 1, builds: builds.from },
    transition: transitionPlan(tr.preset, clamp01(elapsed / total), from, to),
  };
}

/** 手动翻页开始 elapsed 秒后，下一页的页内时间（黑场要等暗下去之后才开始） */
export function manualEntryTime(spec: TransitionSpec | undefined, elapsed: number) {
  const tr = resolveTransition(spec);
  return tr.preset === BLACK_TRANSITION ? Math.max(0, elapsed - tr.duration) : elapsed;
}
