import { Synth, midiToFreq } from './synth';

/**
 * 四首内置配乐（id 和 core/music/catalog.ts 对应）。每首是若干小节的循环，
 * render(synth, bars) 按小节演奏；同一首每次合成的结果完全一样。
 * 和弦用 MIDI 音高写：A 小调 Am–F–C–G 是发布会音乐最常见的进行。
 */

type Chord = number[];
const PROGRESSION: Chord[] = [
  [57, 60, 64], // Am
  [53, 57, 60], // F
  [48, 52, 55], // C
  [55, 59, 62], // G
];
const chordAt = (bar: number) => PROGRESSION[bar % PROGRESSION.length];

export interface TrackDef {
  bpm: number;
  /** 演奏第 bar 小节，t 是这一小节开始的时间（秒），beat 是一拍的时长 */
  bar(s: Synth, bar: number, t: number, beat: number): void;
}

export const TRACK_DEFS: Record<string, TrackDef> = {
  /** 电子脉冲：四拍底鼓 + 十六分音符琶音 + 铺底 */
  pulse: {
    bpm: 118,
    bar(s, bar, t, beat) {
      const c = chordAt(bar);
      s.pad(t, c, beat * 4, 0.05, 900);
      for (let i = 0; i < 4; i++) { s.kick(t + i * beat, 0.8); s.hat(t + i * beat + beat / 2, 0.8); }
      for (let i = 0; i < 16; i++) {
        const n = c[i % 3] + (i % 6 >= 3 ? 12 : 0) + 12;
        s.tone(t + (i * beat) / 4, midiToFreq(n), 0.12, 'square', 0.035, 0.003, 2400);
      }
      s.tone(t, midiToFreq(c[0] - 24), beat * 3.5, 'sawtooth', 0.12, 0.01, 300);
    },
  },
  /** 史诗氛围：慢速宽厚的和弦 + 每两拍一次重击，第四小节加强 */
  epic: {
    bpm: 76,
    bar(s, bar, t, beat) {
      const c = chordAt(bar);
      s.pad(t, [c[0] - 12, ...c, c[0] + 12], beat * 4, 0.05, 1500);
      s.boom(t, bar % 4 === 3 ? 1 : 0.75);
      s.boom(t + beat * 2, 0.5);
      if (bar % 4 === 3) { s.boom(t + beat * 3, 0.6); s.boom(t + beat * 3.5, 0.7); }
      s.tone(t, midiToFreq(c[0] - 24), beat * 4, 'sawtooth', 0.1, 0.3, 250);
    },
  },
  /** 温暖钢琴：分解和弦 + 柔和铺底，没有鼓 */
  warm: {
    bpm: 72,
    bar(s, bar, t, beat) {
      const c = chordAt(bar);
      s.pad(t, c, beat * 4, 0.03, 700);
      s.piano(t, c[0] - 12, 0.22);
      const pattern = [0, 1, 2, 1, 2, 0, 1, 2];
      pattern.forEach((k, i) => s.piano(t + (i * beat) / 2, c[k] + 12, 0.16));
    },
  },
  /** 节奏鼓点：底鼓、军鼓、踩镲 + 跳动的贝斯和和弦短音 */
  drive: {
    bpm: 108,
    bar(s, bar, t, beat) {
      const c = chordAt(bar);
      for (let i = 0; i < 8; i++) s.hat(t + (i * beat) / 2, i % 2 ? 0.6 : 1);
      s.kick(t); s.kick(t + beat * 1.5, 0.7); s.kick(t + beat * 2);
      s.snare(t + beat); s.snare(t + beat * 3);
      const root = c[0] - 24;
      [0, 0.75, 1.5, 2, 2.75, 3.5].forEach((b, i) =>
        s.tone(t + b * beat, midiToFreq(root + (i === 4 ? 12 : 0)), beat * 0.5, 'sawtooth', 0.14, 0.005, 500));
      for (const b of [0.5, 2.5]) for (const n of c) s.tone(t + b * beat, midiToFreq(n + 12), 0.15, 'sawtooth', 0.04, 0.003, 2000);
    },
  },
};

/** 一首配乐一个循环（若干小节）的时长（秒） */
export const LOOP_BARS = 8;
export const loopSeconds = (def: TrackDef) => (60 / def.bpm) * 4 * LOOP_BARS;

/** 合成一首内置配乐的一个循环。返回的音频首尾可以无缝衔接 */
export async function renderBuiltinTrack(id: string, sampleRate = 48000): Promise<AudioBuffer> {
  const def = TRACK_DEFS[id];
  if (!def) throw new Error(`没有这首内置配乐：${id}`);
  const seconds = loopSeconds(def);
  const ctx = new OfflineAudioContext(2, Math.round(seconds * sampleRate), sampleRate);
  const synth = new Synth(ctx);
  const beat = 60 / def.bpm;
  for (let bar = 0; bar < LOOP_BARS; bar++) def.bar(synth, bar, bar * beat * 4, beat);
  return ctx.startRendering();
}
