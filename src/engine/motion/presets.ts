import { clamp01, cubicBezier, easeInOutCubic, easeInOutQuart, easeOutBack, easeOutCubic, easeOutElastic, easeOutExpo, lerp } from '../kit/easing';
import { seeded } from '../kit/random';

/**
 * 入场动画的实现。每个预设是一个纯函数：给定缓动后的进度 k（0 → 1，弹性曲线会略超过 1），
 * 返回元素（或逐字时每个字）相对最终状态的偏移。k = 1 时必须回到最终状态（全部为单位值）。
 * 目录（名字、默认曲线）在 core/motion/catalog.ts，两边靠 id 对应。
 */

export interface MotionState {
  opacity: number;
  x: number;
  y: number;
  z: number;
  scale: number;
  rx: number;
  ry: number;
  rz: number;
}

export const IDENTITY_STATE: Readonly<MotionState> = Object.freeze({ opacity: 1, x: 0, y: 0, z: 0, scale: 1, rx: 0, ry: 0, rz: 0 });

/** 逐字动画里当前这个字的信息 */
export interface UnitInfo {
  index: number;
  count: number;
}

export interface PresetImpl {
  /** 逐字（逐个部件）入场 */
  perUnit?: boolean;
  /** 逐字时，每个字自己的动画占总时长的比例（其余时间用来错开先后） */
  unitSpan?: number;
  state(k: number, unit: UnitInfo): Partial<MotionState>;
}

/** 透明度比位移早一点到位，看起来更利落 */
const fadeIn = (k: number) => clamp01(k * 1.6);

export const PRESETS: Record<string, PresetImpl> = {
  'fade': { state: (k) => ({ opacity: clamp01(k) }) },
  'rise': { state: (k) => ({ opacity: fadeIn(k), y: -(1 - k) * 0.6 }) },
  'drop': { state: (k) => ({ opacity: fadeIn(k), y: (1 - k) * 0.6 }) },
  'slide-left': { state: (k) => ({ opacity: fadeIn(k), x: -(1 - k) * 2.5 }) },
  'slide-right': { state: (k) => ({ opacity: fadeIn(k), x: (1 - k) * 2.5 }) },
  'zoom-in': { state: (k) => ({ opacity: fadeIn(k), scale: lerp(0.6, 1, k) }) },
  'zoom-out': { state: (k) => ({ opacity: fadeIn(k), scale: lerp(1.5, 1, k) }) },
  'push': { state: (k) => ({ opacity: fadeIn(k), z: -(1 - k) * 6 }) },
  'flip': { state: (k) => ({ opacity: fadeIn(k), rx: (1 - k) * (Math.PI / 2) }) },
  'swing': { state: (k) => ({ opacity: fadeIn(k), ry: -(1 - k) * 1.1, z: -(1 - k) * 2 }) },
  'pop': { state: (k) => ({ opacity: clamp01(k * 3), scale: Math.max(0.001, k) }) },
  'spin': { state: (k) => ({ opacity: fadeIn(k), rz: (1 - k) * 0.6, scale: lerp(0.7, 1, k) }) },
  'chars-rise': { perUnit: true, unitSpan: 0.55, state: (k) => ({ opacity: clamp01(k), y: -(1 - k) * 0.35, scale: lerp(1.25, 1, k) }) },
  // 打字机：一个字一个字直接出现，不做渐变
  'typewriter': { perUnit: true, unitSpan: 0.02, state: (k) => ({ opacity: k > 0 ? 1 : 0 }) },
  'chars-scatter': {
    perUnit: true,
    unitSpan: 0.6,
    state: (k, u) => {
      const rnd = seeded(u.index * 7919 + 13);
      const [dx, dy, dz] = [(rnd() - 0.5) * 6, (rnd() - 0.5) * 3.5, -rnd() * 4];
      return { opacity: clamp01(k), x: dx * (1 - k), y: dy * (1 - k), z: dz * (1 - k), rz: (rnd() - 0.5) * 2 * (1 - k) };
    },
  },
};

export const EASING_FUNCTIONS: Record<string, (k: number) => number> = {
  soft: easeOutCubic,
  smooth: easeInOutCubic,
  crisp: easeOutExpo,
  heavy: easeInOutQuart,
  bouncy: easeOutBack,
  elastic: easeOutElastic,
};

/** 曲线名或自定义贝塞尔曲线 → 缓动函数（不认识的名字退回"柔和"） */
export function easingFunction(e: string | readonly [number, number, number, number]): (k: number) => number {
  if (typeof e === 'string') return EASING_FUNCTIONS[e] ?? EASING_FUNCTIONS.soft;
  return cubicBezier(e[0], e[1], e[2], e[3]);
}

/** 补全一个状态 */
export const fullState = (s: Partial<MotionState>): MotionState => ({ ...IDENTITY_STATE, ...s });
