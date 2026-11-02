import { Muxer as Mp4Muxer, ArrayBufferTarget as Mp4Target } from 'mp4-muxer';
import { Muxer as WebMMuxer, ArrayBufferTarget as WebMTarget } from 'webm-muxer';

/**
 * 视频容器策略。新增格式（如 GIF、ProRes）时实现一个 VideoFormat 加进 FORMATS 即可。
 * 按顺序尝试，用第一个浏览器支持的。
 */
export interface VideoSink {
  addChunk(chunk: EncodedVideoChunk, meta?: EncodedVideoChunkMetadata): void;
  addAudioChunk(chunk: EncodedAudioChunk, meta?: EncodedAudioChunkMetadata): void;
  finish(): Blob;
}

/** 音轨参数（没有背景音乐、或浏览器不支持这种音频编码时不带音轨） */
export interface AudioTrack {
  sampleRate: number;
  numberOfChannels: number;
}

export interface VideoFormat {
  id: 'mp4' | 'webm';
  extension: string;
  codecs: string[];
  /** 这种容器里用的音频编码（WebCodecs 的 codec 字符串） */
  audioCodec: string;
  createSink(codec: string, width: number, height: number, fps: number, audio?: AudioTrack): VideoSink;
}

const mp4: VideoFormat = {
  id: 'mp4',
  extension: 'mp4',
  // 先用 4.0 级（1080p，兼容性最好）；超宽屏、4:3 高清的画面比 1080p 大，4.0 级放不下时用 5.1 级
  codecs: ['avc1.640028', 'avc1.4d0028', 'avc1.42002a', 'avc1.640033', 'avc1.4d0033'],
  audioCodec: 'mp4a.40.2', // AAC-LC
  createSink(_codec, width, height, fps, audio) {
    const target = new Mp4Target();
    const muxer = new Mp4Muxer({
      target,
      video: { codec: 'avc', width, height, frameRate: fps },
      audio: audio && { codec: 'aac', ...audio },
      fastStart: 'in-memory',
    });
    return {
      addChunk: (c, m) => muxer.addVideoChunk(c, m),
      addAudioChunk: (c, m) => muxer.addAudioChunk(c, m),
      finish: () => { muxer.finalize(); return new Blob([target.buffer], { type: 'video/mp4' }); },
    };
  },
};

/** 没有 H.264 编码器的浏览器（如开源 Chromium）退回 WebM */
const webm: VideoFormat = {
  id: 'webm',
  extension: 'webm',
  codecs: ['vp09.00.40.08', 'vp09.00.51.08', 'vp8'],
  audioCodec: 'opus',
  createSink(codec, width, height, fps, audio) {
    const target = new WebMTarget();
    const muxer = new WebMMuxer({
      target,
      video: { codec: codec.startsWith('vp09') ? 'V_VP9' : 'V_VP8', width, height, frameRate: fps },
      audio: audio && { codec: 'A_OPUS', ...audio },
    });
    return {
      addChunk: (c, m) => muxer.addVideoChunk(c, m),
      addAudioChunk: (c, m) => muxer.addAudioChunk(c, m),
      finish: () => { muxer.finalize(); return new Blob([target.buffer], { type: 'video/webm' }); },
    };
  },
};

export const FORMATS: VideoFormat[] = [mp4, webm];

export async function pickFormat(width: number, height: number, fps: number, bitrate: number) {
  for (const format of FORMATS) {
    for (const codec of format.codecs) {
      const config: VideoEncoderConfig = { codec, width, height, bitrate, framerate: fps };
      if ((await VideoEncoder.isConfigSupported(config)).supported) return { format, config };
    }
  }
  return null;
}

/** 这种格式能不能编码音轨；能的话返回 AudioEncoder 的配置 */
export async function pickAudioConfig(format: VideoFormat, track: AudioTrack): Promise<AudioEncoderConfig | null> {
  if (typeof AudioEncoder === 'undefined') return null;
  const config: AudioEncoderConfig = { codec: format.audioCodec, bitrate: 192_000, ...track };
  try {
    return (await AudioEncoder.isConfigSupported(config)).supported ? config : null;
  } catch {
    return null;
  }
}
