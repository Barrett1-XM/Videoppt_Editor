/**
 * 内置配乐用的小型合成器：在 OfflineAudioContext 里用振荡器和噪声"演奏"出鼓、贝斯、和弦、琶音。
 * 不依赖任何音频文件，所以没有版权问题、也不增加安装包大小。
 */

export const midiToFreq = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

export class Synth {
  readonly out: GainNode;
  private noise: AudioBuffer;

  constructor(readonly ctx: BaseAudioContext) {
    // 总线：压缩一下，避免多个声部叠加时爆音
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 4;
    this.out = ctx.createGain();
    this.out.gain.value = 0.8;
    this.out.connect(comp).connect(ctx.destination);
    this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    let seed = 1;
    for (let i = 0; i < d.length; i++) {
      seed = (seed * 16807) % 2147483647; // 固定种子，每次合成结果一样
      d[i] = (seed / 2147483647) * 2 - 1;
    }
  }

  private env(t: number, peak: number, attack: number, decay: number) {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    return g;
  }

  kick(t: number, level = 1) {
    const o = this.ctx.createOscillator();
    o.frequency.setValueAtTime(150, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    const g = this.env(t, 0.9 * level, 0.002, 0.35);
    o.connect(g).connect(this.out);
    o.start(t); o.stop(t + 0.4);
  }

  /** 定音鼓式的低沉重击（史诗风格） */
  boom(t: number, level = 1) {
    const o = this.ctx.createOscillator();
    o.frequency.setValueAtTime(90, t);
    o.frequency.exponentialRampToValueAtTime(38, t + 0.6);
    const g = this.env(t, 0.9 * level, 0.005, 1.6);
    o.connect(g).connect(this.out);
    o.start(t); o.stop(t + 1.7);
    this.noiseHit(t, 0.25 * level, 0.3, 'lowpass', 400);
  }

  private noiseHit(t: number, level: number, decay: number, type: BiquadFilterType, freq: number) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    const g = this.env(t, level, 0.001, decay);
    src.connect(f).connect(g).connect(this.out);
    src.start(t, (t * 0.37) % 0.5); src.stop(t + decay + 0.05);
  }

  snare(t: number, level = 1) {
    this.noiseHit(t, 0.35 * level, 0.18, 'bandpass', 1800);
    this.tone(t, 190, 0.12, 'triangle', 0.25 * level, 0.001);
  }

  hat(t: number, level = 1) {
    this.noiseHit(t, 0.12 * level, 0.05, 'highpass', 7000);
  }

  /** 一个音：带包络的振荡器，可选低通（让锯齿波不刺耳） */
  tone(t: number, freq: number, dur: number, type: OscillatorType, level: number, attack = 0.01, cutoff?: number) {
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    const g = this.env(t, level, attack, dur);
    let node: AudioNode = o;
    if (cutoff) {
      const f = this.ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = cutoff;
      node = o.connect(f);
    }
    node.connect(g).connect(this.out);
    o.start(t); o.stop(t + attack + dur + 0.05);
  }

  /** 钢琴感的音：三角波 + 正弦泛音，快速起音、缓慢衰减 */
  piano(t: number, midi: number, level = 0.25) {
    const f = midiToFreq(midi);
    this.tone(t, f, 1.8, 'triangle', level, 0.004, 3000);
    this.tone(t, f * 2, 0.8, 'sine', level * 0.3, 0.004);
  }

  /** 铺底和弦：每个音两只略微失谐的锯齿波，低通后缓慢起落 */
  pad(t: number, notes: number[], dur: number, level = 0.08, cutoff = 1200) {
    for (const n of notes) {
      for (const detune of [-7, 7]) {
        const o = this.ctx.createOscillator();
        o.type = 'sawtooth';
        o.frequency.value = midiToFreq(n);
        o.detune.value = detune;
        const f = this.ctx.createBiquadFilter();
        f.type = 'lowpass';
        f.frequency.value = cutoff;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(level, t + Math.min(0.8, dur * 0.3));
        g.gain.setValueAtTime(level, t + dur * 0.7);
        g.gain.linearRampToValueAtTime(0, t + dur);
        o.connect(f).connect(g).connect(this.out);
        o.start(t); o.stop(t + dur + 0.05);
      }
    }
  }
}
