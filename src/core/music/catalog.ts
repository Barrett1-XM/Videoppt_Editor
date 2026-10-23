import type { MusicSpec } from '../model/types';

/**
 * 背景音乐。内置配乐由程序实时合成（services/audio/builtinTracks.ts），没有版权问题；
 * 用户也可以上传自己的音乐，文件存在本机素材库，文档里只记 "asset:<id>"。
 */
export interface BuiltinTrackInfo {
  id: string;
  label: string;
  mood: string;
}

export const BUILTIN_TRACKS: readonly BuiltinTrackInfo[] = [
  { id: 'pulse', label: '电子脉冲', mood: '科技、紧凑' },
  { id: 'epic', label: '史诗氛围', mood: '宏大、发布会' },
  { id: 'warm', label: '温暖钢琴', mood: '温情、回顾' },
  { id: 'drive', label: '节奏鼓点', mood: '动感、潮流' },
];

export const BUILTIN_PREFIX = 'builtin:';
export const ASSET_PREFIX = 'asset:';
export const DEFAULT_VOLUME = 0.7;

export const findBuiltinTrack = (src: string) =>
  src.startsWith(BUILTIN_PREFIX) ? BUILTIN_TRACKS.find((t) => BUILTIN_PREFIX + t.id === src) : undefined;

export const isAssetRef = (src: string) => src.startsWith(ASSET_PREFIX) && /^asset:[\w-]{4,64}$/.test(src);

export function normalizeMusic(raw: unknown): MusicSpec | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  if (typeof r.src !== 'string' || !(findBuiltinTrack(r.src) || isAssetRef(r.src))) return undefined;
  const out: MusicSpec = { src: r.src };
  if (typeof r.volume === 'number' && Number.isFinite(r.volume)) {
    const v = Math.round(Math.min(1, Math.max(0, r.volume)) * 100) / 100;
    if (v !== DEFAULT_VOLUME) out.volume = v;
  }
  return out;
}
