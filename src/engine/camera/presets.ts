import type { CameraKey, Vec3 } from '../../core/model/types';
import type { ResolvedCamera } from '../../core/camera/camera';
import { REST_CAMERA } from '../../core/camera/camera';
import { easeInOutCubic, easeOutCubic, easeOutExpo, seg } from '../kit/easing';

/**
 * 镜头预设和关键帧的实现：时间 t → 机位。纯数学，不依赖 Three.js，方便测试。
 * 除"呼吸漂移"外，所有预设在运镜结束后都停在标准机位 REST_CAMERA。
 */

export interface CameraPose {
  pos: Vec3;
  target: Vec3;
  /** 竖直视角（度） */
  fov: number;
}

type PresetFn = (k: number, a: number, t: number) => Partial<CameraPose>;

/** 标准机位到画面中心的距离 */
const D = REST_CAMERA.pos[2];
const REST_FOV = REST_CAMERA.fov;

interface PresetImpl {
  ease: (k: number) => number;
  /** k：运镜进度 0→1（已缓动）；a：幅度（1 - k 已乘进去之前的强度）；t：页内时间 */
  pose: PresetFn;
}

const orbit = (sign: number): PresetFn => (k, a) => {
  const ang = sign * 0.6 * a * (1 - k);
  return { pos: [Math.sin(ang) * D, 0.4 * a * (1 - k), Math.cos(ang) * D] };
};

export const CAMERA_IMPLS: Record<string, PresetImpl> = {
  'static': { ease: easeOutCubic, pose: () => ({}) },
  'push-in': { ease: easeOutCubic, pose: (k, a) => ({ pos: [0, 0, D + 3 * a * (1 - k)] }) },
  'pull-out': { ease: easeOutCubic, pose: (k, a) => ({ pos: [0, 0, D - Math.min(3.5, 2 * a) * (1 - k)] }) },
  'orbit-left': { ease: easeInOutCubic, pose: orbit(-1) },
  'orbit-right': { ease: easeInOutCubic, pose: orbit(1) },
  'crane-up': { ease: easeInOutCubic, pose: (k, a) => ({ pos: [0, -2.2 * a * (1 - k), D] }) },
  'crane-down': { ease: easeInOutCubic, pose: (k, a) => ({ pos: [0, 2.6 * a * (1 - k), D] }) },
  'truck': {
    ease: easeInOutCubic,
    pose: (k, a) => { const x = 3 * a * (1 - k); return { pos: [x, 0, D], target: [x * 0.9, 0, 0] }; },
  },
  'dolly-zoom': {
    ease: easeInOutCubic,
    pose: (k, a) => {
      // 视角变化的同时调整距离，让主体大小不变、背景透视在变
      const fov = REST_FOV + 30 * a * (1 - k);
      const z = (D * Math.tan((REST_FOV / 2) * (Math.PI / 180))) / Math.tan((fov / 2) * (Math.PI / 180));
      return { pos: [0, 0, z], fov };
    },
  },
  'low-reveal': {
    ease: easeInOutCubic,
    pose: (k, a) => ({ pos: [0, -1.8 * a * (1 - k), D - 2.5 * a * (1 - k)], target: [0, 0.6 * a * (1 - k), 0] }),
  },
  'drift': {
    ease: easeOutCubic,
    pose: (_k, a, t) => ({
      pos: [0.25 * a * Math.sin(t * 0.31), 0.15 * a * Math.sin(t * 0.23 + 1), D + 0.3 * a * Math.sin(t * 0.17)],
    }),
  },
  'whip': {
    ease: easeOutExpo,
    pose: (k, a) => ({ pos: [6 * a * (1 - k), 0, D], target: [4.5 * a * (1 - k), 0, 0] }),
  },
};

const rest = (): CameraPose => ({ pos: [...REST_CAMERA.pos], target: [...REST_CAMERA.target], fov: REST_FOV });

/** 甩入只用前 0.9 秒，太慢就不像甩了 */
const moveDuration = (c: ResolvedCamera) => (c.preset === 'whip' ? Math.min(c.duration, 0.9) : c.duration);

/** 预设在时间 t 的机位 */
export function presetPose(c: ResolvedCamera, t: number): CameraPose {
  const impl = CAMERA_IMPLS[c.preset];
  if (!impl) return rest();
  const k = impl.ease(seg(t, 0, moveDuration(c)));
  return { ...rest(), ...impl.pose(k, c.intensity, t) };
}

// ---- 关键帧（高级模式） ----

const catmull = (p0: number, p1: number, p2: number, p3: number, u: number) =>
  0.5 * (2 * p1 + (-p0 + p2) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u + (-p0 + 3 * p1 - 3 * p2 + p3) * u * u * u);

const catmull3 = (a: Vec3, b: Vec3, c: Vec3, d: Vec3, u: number): Vec3 =>
  [0, 1, 2].map((i) => catmull(a[i], b[i], c[i], d[i], u)) as Vec3;

/**
 * 关键帧在时间 t 的机位：位置和看向点走平滑曲线（Catmull-Rom），每段内缓入缓出，
 * 所以镜头会在每个关键帧处稍作停顿，适合"一个镜头接一个镜头"的发布会运镜。
 */
export function keyframePose(keys: CameraKey[], t: number): CameraPose {
  if (t <= keys[0].t) return { pos: [...keys[0].pos], target: [...keys[0].target], fov: keys[0].fov };
  const last = keys[keys.length - 1];
  if (t >= last.t) return { pos: [...last.pos], target: [...last.target], fov: last.fov };
  let i = 0;
  while (t > keys[i + 1].t) i++;
  const k0 = keys[Math.max(0, i - 1)], k1 = keys[i], k2 = keys[i + 1], k3 = keys[Math.min(keys.length - 1, i + 2)];
  const u = easeInOutCubic((t - k1.t) / (k2.t - k1.t));
  return {
    pos: catmull3(k0.pos, k1.pos, k2.pos, k3.pos, u),
    target: catmull3(k0.target, k1.target, k2.target, k3.target, u),
    fov: k1.fov + (k2.fov - k1.fov) * u,
  };
}

/** 一页在时间 t 的机位：有关键帧按关键帧，否则按预设 */
export const cameraPose = (c: ResolvedCamera, t: number): CameraPose =>
  c.keys && c.keys.length >= 2 ? keyframePose(c.keys, t) : presetPose(c, t);
