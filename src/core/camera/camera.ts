import type { CameraKey, CameraSpec, Vec3 } from '../model/types';
import { findCameraPreset } from './catalog';

/** 镜头数据的纯函数：默认值、规范化。 */

export const DEFAULT_CAMERA_MOVE = 3.5;
export const CAMERA_MOVE_MIN = 0.5;
export const CAMERA_MOVE_MAX = 15;
export const INTENSITY_MIN = 0;
export const INTENSITY_MAX = 2;
/** 标准机位：所有镜头最后停在这里 */
export const REST_CAMERA: Readonly<{ pos: Vec3; target: Vec3; fov: number }> = Object.freeze({ pos: [0, 0, 10] as Vec3, target: [0, 0, 0] as Vec3, fov: 35 });

export interface ResolvedCamera {
  preset: string;
  intensity: number;
  duration: number;
  keys?: CameraKey[];
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const r2 = (v: number) => Math.round(v * 100) / 100;
const r3 = (v: number) => Math.round(v * 1000) / 1000;

export function resolveCamera(c: CameraSpec): ResolvedCamera {
  return { preset: c.preset, intensity: c.intensity ?? 1, duration: c.duration ?? DEFAULT_CAMERA_MOVE, keys: c.keys };
}

const vec3 = (v: unknown): Vec3 | undefined =>
  Array.isArray(v) && v.length === 3 && v.every(finite) ? (v.map((x) => r3(clamp(x as number, -100, 100))) as Vec3) : undefined;

function normalizeKey(raw: unknown): CameraKey | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const pos = vec3(r.pos), target = vec3(r.target);
  if (!finite(r.t) || !pos || !target) return undefined;
  return { t: r2(clamp(r.t, 0, 60)), pos, target, fov: r2(clamp(finite(r.fov) ? r.fov : 35, 10, 100)) };
}

/** 规范化关键帧：丢掉坏的、按时间排序、同一时间只留一个；不足两个时返回 undefined */
export function normalizeCameraKeys(raw: unknown): CameraKey[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const keys = raw.map(normalizeKey).filter((k): k is CameraKey => !!k).sort((a, b) => a.t - b.t);
  const unique = keys.filter((k, i) => i === 0 || k.t !== keys[i - 1].t);
  return unique.length >= 2 ? unique : undefined;
}

export function normalizeCamera(raw: unknown): CameraSpec | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  if (!findCameraPreset(r.preset)) return undefined;
  const out: CameraSpec = { preset: r.preset as string };
  if (finite(r.intensity)) { const v = r2(clamp(r.intensity, INTENSITY_MIN, INTENSITY_MAX)); if (v !== 1) out.intensity = v; }
  if (finite(r.duration)) out.duration = r2(clamp(r.duration, CAMERA_MOVE_MIN, CAMERA_MOVE_MAX));
  const keys = normalizeCameraKeys(r.keys);
  if (keys) out.keys = keys;
  return out;
}
