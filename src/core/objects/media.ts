import type { ModelObject, VideoObject } from '../model/types';

/**
 * 视频和 3D 模型元素（v1.16）的纯计算：裁剪范围、某一时刻视频该在哪一秒、模型的转角。
 * 画面是时间的纯函数：给定"开始播放以后过了多少秒"，视频的画面就是确定的，所以预览、放映、导出一致。
 */

export const VIDEO_MAX_MB = 300;
/** 视频至少留多长（秒），裁剪时两端不能挨得更近 */
export const VIDEO_MIN_LENGTH = 0.5;
/** 视频最长多少秒（再长做演示也不合适，读进来也慢） */
export const VIDEO_LENGTH_MAX = 3600;

/** 裁剪后的范围（秒）：start ≤ end，至少 VIDEO_MIN_LENGTH（视频本身更短时就是整段） */
export function videoRange(o: Pick<VideoObject, 'length' | 'trimStart' | 'trimEnd'>): { start: number; end: number; span: number } {
  const len = Math.max(0, o.length);
  const start = Math.min(Math.max(0, o.trimStart ?? 0), Math.max(0, len - Math.min(VIDEO_MIN_LENGTH, len)));
  const end = Math.max(start + Math.min(VIDEO_MIN_LENGTH, len - start), Math.min(len, o.trimEnd ?? len));
  return { start, end, span: end - start };
}

export interface VideoFrameState {
  /** 视频该停在 / 播到第几秒（视频自己的时间） */
  time: number;
  /** 这一刻在播（还没开始、已经播完都是 false） */
  playing: boolean;
}

/**
 * 开始播放以后过了 local 秒（负数 = 还没开始）时视频的状态：没开始停在裁剪的起点；
 * 循环时绕回起点；不循环时播完停在最后一帧。
 */
export function videoStateAt(o: Pick<VideoObject, 'length' | 'trimStart' | 'trimEnd' | 'loop'>, local: number | null): VideoFrameState {
  const { start, end, span } = videoRange(o);
  if (local === null || !(local >= 0) || span <= 0) return { time: start, playing: false };
  if (o.loop) return { time: start + (local % span), playing: true };
  return local >= span ? { time: end, playing: false } : { time: start + local, playing: true };
}

/** 把 "第几秒" 显示成 m:ss.s */
export function formatMediaTime(sec: number): string {
  const s = Math.max(0, sec);
  const m = Math.floor(s / 60);
  const rest = s - m * 60;
  return `${m}:${rest < 10 ? '0' : ''}${rest.toFixed(1)}`;
}

// ---------- 3D 模型 ----------

export const MODEL_DEFAULT_YAW = -30;
export const MODEL_DEFAULT_PITCH = 10;
export const MODEL_PITCH_LIMIT = 60;
export const MODEL_SPIN_MAX = 90;

/** 时间 t（秒）时模型的转角（度） */
export function modelPoseAt(o: Pick<ModelObject, 'yaw' | 'pitch' | 'spin'>, t: number): { yaw: number; pitch: number } {
  const yaw = (o.yaw ?? MODEL_DEFAULT_YAW) + (o.spin ?? 0) * Math.max(0, t);
  return { yaw, pitch: o.pitch ?? MODEL_DEFAULT_PITCH };
}
