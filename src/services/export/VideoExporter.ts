import type { Presentation } from '../../core/model/types';
import { Engine, frameCount } from '../../engine';
import { planSlideFrame } from '../../core/timeline';
import { deckChrome } from '../../core/footer';
import { totalDuration, withoutHidden } from '../../core/model/queries';
import { pickAudioConfig, pickFormat } from './encoders';
import { encodeAudio } from './audioEncoding';
import { SAMPLE_RATE, renderSoundtrack } from '../audio/soundtrack';

export interface ExportOptions {
  width: number;
  height: number;
  fps: number;
  bitrate?: number;
  onProgress?: (done: number, total: number) => void;
  signal?: AbortSignal;
}

export interface ExportResult {
  blob: Blob;
  extension: string;
  /** 导出成功但有需要告诉用户的情况（例如浏览器不支持音频编码，导出的视频没有声音） */
  warnings: string[];
}

export const isVideoExportSupported = () => typeof window !== 'undefined' && 'VideoEncoder' in window;

/**
 * 逐帧离线渲染整份演示并编码成视频，全部在浏览器里完成。
 * 因为每个效果都是时间的纯函数，第 n 帧就是按画面计划画出的 n / fps 时刻，和预览完全一致。
 */
/** 1080p 用 12 Mbps；更大的画面（超宽屏、4:3 高清）按像素数加码，画质不打折 */
const BITRATE_1080P = 12_000_000;
const defaultBitrate = (width: number, height: number) => Math.round(BITRATE_1080P * Math.max(1, (width * height) / (1920 * 1080)));

export async function exportVideo(deck: Presentation, o: ExportOptions): Promise<ExportResult> {
  // 隐藏的页不进视频（和放映一样）
  const doc = withoutHidden(deck);
  if (!isVideoExportSupported()) throw new Error('当前浏览器不支持视频编码（WebCodecs），请使用新版 Chrome 或 Edge。');
  const picked = await pickFormat(o.width, o.height, o.fps, o.bitrate ?? defaultBitrate(o.width, o.height));
  if (!picked) throw new Error('当前浏览器没有可用的视频编码器，请使用新版 Chrome 或 Edge。');
  const { format, config } = picked;
  const warnings: string[] = [];

  // 背景音乐：先混好整段配乐，确认浏览器能编码这种音轨，再建封装器
  let soundtrack: AudioBuffer | undefined;
  let audioConfig: AudioEncoderConfig | null = null;
  if (doc.music) {
    const track = { sampleRate: SAMPLE_RATE, numberOfChannels: 2 };
    audioConfig = await pickAudioConfig(format, track);
    if (!audioConfig) warnings.push('当前浏览器不支持音频编码，导出的视频没有背景音乐。用新版 Chrome 或 Edge 可以带上音乐。');
    else {
      try {
        soundtrack = await renderSoundtrack(doc.music, totalDuration(doc));
      } catch (e) {
        audioConfig = null;
        warnings.push(`背景音乐没能加入视频：${(e as Error).message || e}`);
      }
    }
  }
  const sink = format.createSink(config.codec, o.width, o.height, o.fps, soundtrack && audioConfig ? { sampleRate: SAMPLE_RATE, numberOfChannels: 2 } : undefined);
  if (soundtrack && audioConfig) await encodeAudio(soundtrack, audioConfig, (c, m) => sink.addAudioChunk(c, m));

  let failure: unknown;
  const encoder = new VideoEncoder({ output: (c, m) => sink.addChunk(c, m), error: (e) => { failure = e; } });
  encoder.configure(config);

  const canvas = document.createElement('canvas');
  canvas.width = o.width;
  canvas.height = o.height;
  const engine = new Engine(canvas, o.width, o.height, { preserveDrawingBuffer: true, media: { mode: 'frames' } });
  const chrome = deckChrome(doc);
  const total = doc.slides.reduce((n, s) => n + frameCount(s.duration, o.fps), 0);
  let frame = 0;
  try {
    let prepared = '';
    for (let index = 0; index < doc.slides.length; index++) {
      const n = frameCount(doc.slides[index].duration, o.fps);
      for (let i = 0; i < n; i++) {
        if (o.signal?.aborted) throw new DOMException('已取消', 'AbortError');
        if (failure) throw failure;
        const plan = planSlideFrame(doc, index, i / o.fps);
        // 只在画面里的页面变了（翻页、转场开始/结束）时准备场景
        const want = `${plan.main.slide.id}|${plan.from?.slide.id ?? ''}`;
        if (want !== prepared) {
          await engine.prepare(plan, doc.theme, chrome);
          prepared = want;
        }
        await engine.settleMedia(plan);
        engine.renderPlan(plan);
        const vf = new VideoFrame(canvas, { timestamp: Math.round((frame * 1e6) / o.fps), duration: Math.round(1e6 / o.fps) });
        encoder.encode(vf, { keyFrame: frame % (o.fps * 2) === 0 });
        vf.close();
        frame++;
        while (encoder.encodeQueueSize > 8) await new Promise((r) => setTimeout(r, 1));
        if (frame % 5 === 0) {
          o.onProgress?.(frame, total);
          await new Promise((r) => setTimeout(r, 0)); // 让界面有机会刷新
        }
      }
    }
    await encoder.flush();
    if (failure) throw failure;
    o.onProgress?.(total, total);
    return { blob: sink.finish(), extension: format.extension, warnings };
  } finally {
    if (encoder.state !== 'closed') encoder.close();
    engine.dispose();
  }
}
