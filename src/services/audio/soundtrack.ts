import type { MusicSpec } from '../../core/model/types';
import { ASSET_PREFIX, DEFAULT_VOLUME, findBuiltinTrack } from '../../core/music/catalog';
import { renderBuiltinTrack } from './builtinTracks';
import { AssetStore } from '../storage/assetStore';

/** 背景音乐的取用与混音：把文档里的 MusicSpec 变成可以播放或编码的音频。 */

export const SAMPLE_RATE = 48000;
/** 开头淡入、结尾淡出的时长（秒） */
const FADE_IN = 0.5;
const FADE_OUT = 2;

const cache = new Map<string, Promise<AudioBuffer>>();

/** 音源的原始音频（内置配乐是一个循环，上传的音乐是整首）。结果会缓存 */
export function loadMusicSource(src: string): Promise<AudioBuffer> {
  let p = cache.get(src);
  if (!p) {
    p = decodeSource(src);
    p.catch(() => cache.delete(src));
    cache.set(src, p);
  }
  return p;
}

async function decodeSource(src: string): Promise<AudioBuffer> {
  const builtin = findBuiltinTrack(src);
  if (builtin) return renderBuiltinTrack(builtin.id, SAMPLE_RATE);
  if (src.startsWith(ASSET_PREFIX)) {
    const asset = await AssetStore.get(src.slice(ASSET_PREFIX.length));
    if (!asset) throw new Error('找不到这首音乐文件，可能是在别的电脑上添加的。请重新上传。');
    const ctx = new OfflineAudioContext(2, 1, SAMPLE_RATE);
    return ctx.decodeAudioData(await asset.blob.arrayBuffer());
  }
  throw new Error(`不认识的音乐：${src}`);
}

/**
 * 整份演示的配乐：音源循环铺满 seconds 秒，按音量缩放，开头淡入、结尾淡出。导出视频用。
 */
export async function renderSoundtrack(music: MusicSpec, seconds: number): Promise<AudioBuffer> {
  const source = await loadMusicSource(music.src);
  const ctx = new OfflineAudioContext(2, Math.max(1, Math.round(seconds * SAMPLE_RATE)), SAMPLE_RATE);
  const node = ctx.createBufferSource();
  node.buffer = source;
  node.loop = true;
  const gain = ctx.createGain();
  const volume = music.volume ?? DEFAULT_VOLUME;
  gain.gain.setValueAtTime(0, 0);
  gain.gain.linearRampToValueAtTime(volume, Math.min(FADE_IN, seconds / 2));
  gain.gain.setValueAtTime(volume, Math.max(seconds / 2, seconds - FADE_OUT));
  gain.gain.linearRampToValueAtTime(0, seconds);
  node.connect(gain).connect(ctx.destination);
  node.start(0);
  return ctx.startRendering();
}

/** 实时播放背景音乐（放映、试听）：循环播放，stop() 时淡出 */
export class MusicPlayer {
  private ctx?: AudioContext;
  private gain?: GainNode;
  private node?: AudioBufferSourceNode;
  private stopped = false;

  async play(music: MusicSpec) {
    const buffer = await loadMusicSource(music.src);
    if (this.stopped) return;
    const ctx = (this.ctx = new AudioContext());
    this.gain = ctx.createGain();
    this.gain.gain.setValueAtTime(0, ctx.currentTime);
    this.gain.gain.linearRampToValueAtTime(music.volume ?? DEFAULT_VOLUME, ctx.currentTime + FADE_IN);
    this.node = ctx.createBufferSource();
    this.node.buffer = buffer;
    this.node.loop = true;
    this.node.connect(this.gain).connect(ctx.destination);
    this.node.start();
  }

  stop() {
    this.stopped = true;
    const ctx = this.ctx;
    if (!ctx || !this.gain) return;
    this.gain.gain.cancelScheduledValues(ctx.currentTime);
    this.gain.gain.setValueAtTime(this.gain.gain.value, ctx.currentTime);
    this.gain.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.4);
    setTimeout(() => ctx.close().catch(() => {}), 500);
  }
}
