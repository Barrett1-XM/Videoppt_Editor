import type { Build, BuildKind, BuildStart, Slide } from '../model/types';
import { createId } from '../model/ids';
import { slideElements } from '../effects/catalog';
import { PLAY_PRESET, buildKindInfo, presetsFor } from './catalog';

/** 编辑点击动画序列的纯函数（命令在 core/commands/builds.ts 里调用它们） */

/** 新的一项：用这种动画的默认预设 */
export function createBuild(ref: string, kind: BuildKind, start: BuildStart = 'click', preset?: string): Build {
  return { id: createId(), ref, kind, preset: preset ?? buildKindInfo(kind).preset, start };
}

/** 每一项在第几步（0 = 翻页时自动播），动画窗格显示步号用 */
export function stepNumbers(builds: readonly Build[]): number[] {
  let step = 0;
  return builds.map((b) => (b.start === 'click' ? ++step : step));
}

/** 把第 from 项挪到第 to 个位置 */
export function moveInList<T>(list: readonly T[], from: number, to: number): T[] {
  if (from === to || from < 0 || from >= list.length) return [...list];
  const out = [...list];
  const [item] = out.splice(from, 1);
  out.splice(Math.max(0, Math.min(out.length, to)), 0, item);
  return out;
}

/** 列表页（要点、数字、时间线……）里的列表元素，按顺序；不是列表页时为空 */
export function listItemRefs(slide: Slide): string[] {
  return slideElements(slide).filter((e) => e.item).map((e) => e.key);
}

export interface StepByStepOptions {
  /** 出现的预设 */
  preset?: string;
  /** 下一条出现时把上一条变暗，观众的注意力跟着讲到的那一条走 */
  dimPrevious?: boolean;
}

/**
 * "逐条点出"：refs 里的东西每点一下出现一个。原来作用在这些东西上的点击动画先去掉，
 * 新的几项接在序列末尾（其他东西的点击动画不受影响）。
 */
export function stepByStep(builds: readonly Build[], refs: readonly string[], o: StepByStepOptions = {}): Build[] {
  const targets = new Set(refs);
  const out = builds.filter((b) => !targets.has(b.ref));
  refs.forEach((ref, i) => {
    out.push(createBuild(ref, 'enter', 'click', o.preset));
    if (o.dimPrevious && i > 0) out.push(createBuild(refs[i - 1], 'emphasis', 'with', 'dim'));
  });
  return out;
}

/** 这些东西身上有没有点击动画 */
export const hasBuildsFor = (builds: readonly Build[] | undefined, refs: readonly string[]) =>
  !!builds?.some((b) => refs.includes(b.ref));

/** 这一项是"播放视频"吗 */
export const isPlayBuild = (b: Build) => b.kind === 'emphasis' && b.preset === PLAY_PRESET;

/** 这个视频有没有"播放视频"的点击动画（有 = 点到那一步才播，没有 = 出现时自动播） */
export const playBuildsOf = (builds: readonly Build[] | undefined, ref: string) => (builds ?? []).filter((b) => b.ref === ref && isPlayBuild(b));

/** 某种点击动画可以给这个东西用的预设：播放视频只给视频 */
export const presetsForItem = (kind: BuildKind, isVideo: boolean) => presetsFor(kind).filter((p) => !p.media || isVideo);
