import type { MotionLevel, TransitionSpec } from '../model/types';
import { BLACK_TRANSITION, resolveTransition } from '../transitions/catalog';

/**
 * 动效强度（Theme.motion）：整份演示的动画"有多猛"，一处设置，预览、放映、导出都按它画。
 *
 * - 静态：不做动画，每页直接是最后停住的画面（像传统幻灯片），翻页统一用短叠化。
 *   适合比赛答辩、课堂汇报这类评委要看清内容的场合，也适合导出给别人翻看。
 * - 克制：镜头运动和入场位移减半，甩镜、穿越缩放、漏光这类张扬的转场换成叠化。
 * - 标准：设计好的样子。
 * - 强烈：镜头运动和入场位移加大，更有冲击力。
 *
 * 幅度只改"动多远"，不改"什么时候到位"：每页最后停住的画面在四档里完全一样，排好的版面不会变。
 * 效果自己内部的动画（粒子、数字滚动……）不受幅度影响；静态时连它们也停在最后的画面。
 */

export const MOTION_LEVELS: readonly { id: MotionLevel; label: string; description: string }[] = [
  { id: 'static', label: '静态', description: '不做动画，每页直接显示最后的画面，翻页只是淡入淡出。适合答辩、汇报。' },
  { id: 'subtle', label: '克制', description: '镜头和入场动作减半，转场换成柔和的叠化。适合正式场合。' },
  { id: 'standard', label: '标准', description: '设计好的样子。' },
  { id: 'strong', label: '强烈', description: '镜头和入场动作加大，更有冲击力。适合发布会开场、活动暖场。' },
];

export const DEFAULT_MOTION_LEVEL: MotionLevel = 'standard';

/** 每一档的运动幅度：镜头、入场位移相对"标准"的倍数 */
const AMPLITUDE: Record<MotionLevel, number> = { static: 0, subtle: 0.5, standard: 1, strong: 1.4 };

/** 静态时翻页的叠化（以及黑场）时长上限 */
export const STATIC_TRANSITION_DURATION = 0.4;

/** 克制时换成叠化的转场 */
const LOUD_TRANSITIONS = new Set(['zoom', 'whip', 'leak', 'pan']);

export const isMotionLevel = (v: unknown): v is MotionLevel => MOTION_LEVELS.some((l) => l.id === v);

export const resolveMotionLevel = (v: MotionLevel | undefined): MotionLevel => v ?? DEFAULT_MOTION_LEVEL;

/** 规范化；"标准"是缺省值，不写进文档 */
export function normalizeMotionLevel(raw: unknown): MotionLevel | undefined {
  return isMotionLevel(raw) && raw !== DEFAULT_MOTION_LEVEL ? raw : undefined;
}

/** 运动幅度倍数：0 = 不动，1 = 标准 */
export const motionAmplitude = (level: MotionLevel | undefined) => AMPLITUDE[resolveMotionLevel(level)];

/**
 * 这一档下实际用的转场（页面上设置的不变，只是放映、导出时这样画）。
 * 返回 undefined 表示黑场（和页面上没设置时一样）。
 */
export function transitionForLevel(spec: TransitionSpec | undefined, level: MotionLevel | undefined): TransitionSpec | undefined {
  switch (resolveMotionLevel(level)) {
    case 'static': {
      const tr = resolveTransition(spec);
      const duration = Math.min(tr.duration, STATIC_TRANSITION_DURATION);
      return { preset: tr.preset === BLACK_TRANSITION ? BLACK_TRANSITION : 'crossfade', duration };
    }
    case 'subtle':
      return spec && LOUD_TRANSITIONS.has(spec.preset) ? { ...spec, preset: 'crossfade' } : spec;
    default:
      return spec;
  }
}

/** 这一档会不会换掉页面上设置的转场（属性面板据此提示） */
export function levelOverridesTransition(spec: TransitionSpec | undefined, level: MotionLevel | undefined): boolean {
  return JSON.stringify(resolveTransition(transitionForLevel(spec, level))) !== JSON.stringify(resolveTransition(spec));
}
