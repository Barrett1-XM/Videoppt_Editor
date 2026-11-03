import type { Build, Slide } from '../model/types';
import type { Command } from './types';
import { mapSlide } from './helpers';
import { normalizeBuild } from '../builds/normalize';
import { buildKindInfo, findBuildPreset } from '../builds/catalog';
import { moveInList, stepByStep, type StepByStepOptions } from '../builds/edit';

/**
 * 点击动画的命令。序列存在 Slide.builds 里，顺序就是放映时的顺序。
 * 每一项改完都过一遍规范化（范围夹紧、预设和种类对得上），空序列直接去掉字段。
 */

/** 换掉一页的点击动画序列；内容没变时返回原页面 */
function withBuilds(s: Slide, builds: Build[]): Slide {
  const before = s.builds ?? [];
  if (builds.length === before.length && builds.every((b, i) => b === before[i])) return s;
  const next = { ...s };
  if (builds.length) next.builds = builds;
  else delete next.builds;
  return next;
}

/** 加一项（缺省加在末尾），并选中它作用的东西 */
export function addBuild(slideId: string, build: Build, index?: number): Command {
  return {
    label: '添加点击动画',
    run: (doc) => mapSlide(doc, slideId, (s) => {
      const list = [...(s.builds ?? [])];
      list.splice(index ?? list.length, 0, build);
      return withBuilds(s, list);
    }),
  };
}

/** 改一项（换预设、开始方式、时长、延迟、曲线）。连续拖动同一项的滑块合并成一步撤销 */
export function updateBuild(slideId: string, id: string, patch: Partial<Omit<Build, 'id' | 'ref'>>): Command {
  return {
    label: '修改点击动画',
    mergeKey: `build:${slideId}:${id}:${Object.keys(patch).sort().join()}`,
    run: (doc) => mapSlide(doc, slideId, (s) => withBuilds(s, (s.builds ?? []).map((b) => {
      if (b.id !== id) return b;
      const merged: Record<string, unknown> = { ...b, ...patch };
      // 显式传 undefined 表示恢复默认
      for (const k of Object.keys(patch)) if ((patch as Record<string, unknown>)[k] === undefined) delete merged[k];
      // 换了种类、原来的预设在新种类里没有时，换成新种类的默认预设
      if (patch.kind && !findBuildPreset(patch.kind, merged.preset as string)) merged.preset = buildKindInfo(patch.kind).preset;
      return normalizeBuild(merged) ?? b;
    }))),
  };
}

export function removeBuild(slideId: string, id: string): Command {
  return {
    label: '删除点击动画',
    run: (doc) => mapSlide(doc, slideId, (s) => withBuilds(s, (s.builds ?? []).filter((b) => b.id !== id))),
  };
}

/** 调整顺序：把第 from 项挪到第 to 个位置 */
export function moveBuild(slideId: string, from: number, to: number): Command {
  return {
    label: '调整动画顺序',
    run: (doc) => mapSlide(doc, slideId, (s) => (from === to ? s : withBuilds(s, moveInList(s.builds ?? [], from, to)))),
  };
}

/** 去掉这些东西身上的所有点击动画；不给 refs 就清空整页 */
export function clearBuilds(slideId: string, refs?: readonly string[]): Command {
  return {
    label: refs ? '去掉点击动画' : '清空点击动画',
    run: (doc) => mapSlide(doc, slideId, (s) => withBuilds(s, refs ? (s.builds ?? []).filter((b) => !refs.includes(b.ref)) : [])),
  };
}

/** 逐条点出：refs 里的东西每点一下出现一个（见 core/builds/edit.ts 的 stepByStep） */
export function setStepByStep(slideId: string, refs: readonly string[], o: StepByStepOptions = {}): Command {
  return {
    label: '逐条点出',
    run: (doc) => mapSlide(doc, slideId, (s) => withBuilds(s, stepByStep(s.builds ?? [], refs, o))),
  };
}
