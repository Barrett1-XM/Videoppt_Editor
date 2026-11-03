import type { BuildKind, BuildStart } from '../model/types';
import { ENTER_PRESETS, findEnterPreset } from '../motion/catalog';

/**
 * 点击动画的目录（纯数据）：种类、开始方式、强调和消失的预设。
 * 出现直接用入场动画的预设（core/motion/catalog.ts）；消失是入场预设倒着播，所以只列整体动作的那些；
 * 强调的具体动作在 engine/motion/emphasis.ts 实现，两边靠 id 对应（有单元测试保证）。
 */

export interface BuildKindInfo {
  id: BuildKind;
  label: string;
  /** 动画窗格里的动词："出现：标题" */
  verb: string;
  /** 默认时长（秒） */
  duration: number;
  /** 新加一项时用的预设 */
  preset: string;
}

export const BUILD_KINDS: readonly BuildKindInfo[] = [
  { id: 'enter', label: '出现', verb: '出现', duration: 0.7, preset: 'rise' },
  { id: 'emphasis', label: '强调', verb: '强调', duration: 0.8, preset: 'pulse' },
  { id: 'exit', label: '消失', verb: '消失', duration: 0.6, preset: 'fade' },
];

export interface BuildStartInfo {
  id: BuildStart;
  label: string;
  hint: string;
}

export const BUILD_STARTS: readonly BuildStartInfo[] = [
  { id: 'click', label: '单击时', hint: '放映时点一下（或按空格、→）才播放' },
  { id: 'with', label: '与上一项同时', hint: '和上一项一起开始' },
  { id: 'after', label: '上一项之后', hint: '上一项播完接着播' },
];

export interface BuildPresetInfo {
  id: string;
  label: string;
  /** 推荐搭配的曲线 */
  easing: string;
  /** 强调：播完保持（放大、变暗），否则播完回到原样（脉冲、抖动） */
  holds?: boolean;
  /** 只对视频有用（播放视频） */
  media?: boolean;
}

/** 消失：入场预设倒着播。逐字的预设倒放不自然，不列 */
export const EXIT_PRESETS: readonly BuildPresetInfo[] = [
  { id: 'fade', label: '淡出', easing: 'smooth' },
  { id: 'rise', label: '下沉消失', easing: 'smooth' },
  { id: 'drop', label: '上升消失', easing: 'smooth' },
  { id: 'slide-left', label: '向左滑出', easing: 'smooth' },
  { id: 'slide-right', label: '向右滑出', easing: 'smooth' },
  { id: 'zoom-in', label: '缩小消失', easing: 'smooth' },
  { id: 'zoom-out', label: '放大消失', easing: 'smooth' },
  { id: 'push', label: '飞向远处', easing: 'smooth' },
  { id: 'flip', label: '翻转消失', easing: 'smooth' },
  { id: 'pop', label: '收起', easing: 'smooth' },
];

/** 强调 */
export const EMPHASIS_PRESETS: readonly BuildPresetInfo[] = [
  { id: 'pulse', label: '脉冲', easing: 'smooth' },
  { id: 'grow', label: '放大', easing: 'bouncy', holds: true },
  { id: 'dim', label: '变暗', easing: 'smooth', holds: true },
  { id: 'shake', label: '抖动', easing: 'smooth' },
  { id: 'spin', label: '旋转一圈', easing: 'heavy' },
  { id: 'flash', label: '闪烁', easing: 'smooth' },
  // 视频：到这一步才开始播（画面上没有动作，视频元素按这一项的开始时刻起播）
  { id: 'play', label: '播放视频', easing: 'smooth', holds: true, media: true },
];

/** "播放视频"这一项的预设 id */
export const PLAY_PRESET = 'play';

/** 某种点击动画可选的预设 */
export function presetsFor(kind: BuildKind): readonly BuildPresetInfo[] {
  return kind === 'enter' ? ENTER_PRESETS : kind === 'exit' ? EXIT_PRESETS : EMPHASIS_PRESETS;
}

export const findBuildPreset = (kind: BuildKind, id: string | undefined): BuildPresetInfo | undefined =>
  kind === 'enter' ? findEnterPreset(id) : presetsFor(kind).find((p) => p.id === id);

export const findBuildKind = (id: unknown) => BUILD_KINDS.find((k) => k.id === id);
export const isBuildStart = (id: unknown): id is BuildStart => BUILD_STARTS.some((s) => s.id === id);
export const buildKindInfo = (kind: BuildKind) => BUILD_KINDS.find((k) => k.id === kind)!;
