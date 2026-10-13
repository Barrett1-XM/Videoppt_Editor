import { Muxer as Mp4Muxer, ArrayBufferTarget as Mp4Target } from 'mp4-muxer';
import { Muxer as WebMMuxer, ArrayBufferTarget as WebMTarget } from 'webm-muxer';

/**
 * 视频容器策略。新增格式（如 GIF、ProRes）时实现一个 VideoFormat 加进 FORMATS 即可。
 * 按顺序尝试，用第一个浏览器支持的。
 */
export interface VideoSink {
  addChunk(chunk: EncodedVideoChunk, meta?: EncodedVideoChunkMetadata): void;
  finish(): Blob;
}

export interface VideoFormat {
  id: 'mp4' | 'webm';
  extension: string;
  codecs: string[];
  createSink(codec: string, width: number, height: number, fps: number): VideoSink;
}

const mp4: VideoFormat = {
  id: 'mp4',
  extension: 'mp4',
  codecs: ['avc1.640028', 'avc1.4d0028', 'avc1.42002a'],
  createSink(_codec, width, height, fps) {
    const target = new Mp4Target();
    const muxer = new Mp4Muxer({ target, video: { codec: 'avc', width, height, frameRate: fps }, fastStart: 'in-memory' });
    return {
      addChunk: (c, m) => muxer.addVideoChunk(c, m),
      finish: () => { muxer.finalize(); return new Blob([target.buffer], { type: 'video/mp4' }); },
    };
  },
};

/** 没有 H.264 编码器的浏览器（如开源 Chromium）退回 WebM */
const webm: VideoFormat = {
  id: 'webm',
  extension: 'webm',
  codecs: ['vp09.00.40.08', 'vp8'],
  createSink(codec, width, height, fps) {
    const target = new WebMTarget();
    const muxer = new WebMMuxer({ target, video: { codec: codec.startsWith('vp09') ? 'V_VP9' : 'V_VP8', width, height, frameRate: fps } });
    return {
      addChunk: (c, m) => muxer.addVideoChunk(c, m),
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
