/** 把一段完整的音频（AudioBuffer）编码成音轨数据块，交给封装器。导出视频时在画面之前一次性做完。 */

/** 每个数据块的长度（采样数），约 0.02 秒 */
const CHUNK_FRAMES = 1024;

export async function encodeAudio(
  buffer: AudioBuffer,
  config: AudioEncoderConfig,
  onChunk: (chunk: EncodedAudioChunk, meta?: EncodedAudioChunkMetadata) => void,
): Promise<void> {
  let failure: unknown;
  const encoder = new AudioEncoder({ output: onChunk, error: (e) => { failure = e; } });
  encoder.configure(config);
  const channels = buffer.numberOfChannels;
  const planes = Array.from({ length: channels }, (_, c) => buffer.getChannelData(c));
  try {
    for (let start = 0; start < buffer.length; start += CHUNK_FRAMES) {
      if (failure) throw failure;
      const frames = Math.min(CHUNK_FRAMES, buffer.length - start);
      // f32-planar：各声道的数据首尾相接
      const data = new Float32Array(frames * channels);
      planes.forEach((p, c) => data.set(p.subarray(start, start + frames), c * frames));
      const ad = new AudioData({
        format: 'f32-planar', sampleRate: buffer.sampleRate, numberOfFrames: frames, numberOfChannels: channels,
        timestamp: Math.round((start / buffer.sampleRate) * 1e6), data,
      });
      encoder.encode(ad);
      ad.close();
      if (encoder.encodeQueueSize > 32) await new Promise((r) => setTimeout(r, 0));
    }
    await encoder.flush();
    if (failure) throw failure;
  } finally {
    if (encoder.state !== 'closed') encoder.close();
  }
}
