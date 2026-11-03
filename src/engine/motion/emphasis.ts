import { lerp } from '../kit/easing';
import type { MotionState } from './presets';

/**
 * 强调动画的实现：给定原始进度 p（0 → 1）和缓动函数，返回相对原样的偏移。
 * 播完保持的（放大、变暗）在 p = 1 时停在强调后的样子；其余的在 p = 1 时回到原样。
 * 目录（名字、是否保持）在 core/builds/catalog.ts，两边靠 id 对应（有单元测试保证一一对应）。
 */
export type EmphasisImpl = (p: number, ease: (k: number) => number) => Partial<MotionState>;

const TURN = Math.PI * 2;

export const EMPHASIS: Record<string, EmphasisImpl> = {
  // 轻轻放大再回来
  'pulse': (p) => ({ scale: 1 + 0.12 * Math.sin(Math.PI * p) }),
  'grow': (p, ease) => ({ scale: lerp(1, 1.18, ease(p)) }),
  'dim': (p, ease) => ({ opacity: lerp(1, 0.3, ease(p)) }),
  // 左右晃三下，越晃越小
  'shake': (p) => ({ x: 0.12 * Math.sin(p * 3 * TURN) * (1 - p) }),
  'spin': (p, ease) => ({ rz: -TURN * ease(p) }),
  // 暗两下
  'flash': (p) => ({ opacity: 0.25 + 0.75 * (0.5 + 0.5 * Math.cos(2 * TURN * p)) }),
  // 播放视频：画面不动，视频元素按这一项的开始时刻起播（见 engine/objects/video.ts）
  'play': () => ({}),
};
