import * as THREE from 'three';
import { canvasTexture } from './canvas';
import { seg, lerp, easeOutCubic } from './easing';
import { SANS_STACK } from '../../core/fonts/catalog';

/** 系统黑体。效果里请优先用 ctx.style 给的字体（跟随画面风格） */
export const FONT_STACK = SANS_STACK;

// ---------- 文字：带"扫光"的着色器材质 ----------

const textVert = /* glsl */ `
  varying vec2 vUv;
  varying vec2 vWorld;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorld = wp.xy;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }`;
/**
 * 扫光：一条竖直的光带（世界坐标 x = sweepX）叠加到字上，颜色 sweepColor。
 * 遮罩：世界坐标 y 低于 maskY 的部分不显示（maskSoft 是边缘的柔和宽度），做"从一条线后面升起"的揭示。
 */
const textFrag = /* glsl */ `
  uniform sampler2D map;
  uniform float opacity;
  uniform float sweepX;
  uniform float sweepStrength;
  uniform vec3 sweepColor;
  uniform float maskY;
  uniform float maskSoft;
  uniform vec3 tint;
  varying vec2 vUv;
  varying vec2 vWorld;
  void main() {
    vec4 c = texture2D(map, vUv);
    float band = exp(-pow((vWorld.x - sweepX) / 0.55, 2.0));
    c.rgb = c.rgb * tint + sweepColor * (band * sweepStrength);
    float shown = smoothstep(maskY - maskSoft, maskY + maskSoft, vWorld.y);
    gl_FragColor = vec4(c.rgb, c.a * opacity * shown);
  }`;

export function makeTextMaterial(map: THREE.Texture) {
  return new THREE.ShaderMaterial({
    uniforms: {
      map: { value: map },
      opacity: { value: 1 },
      sweepX: { value: -100 },
      sweepStrength: { value: 0 },
      sweepColor: { value: new THREE.Color(1, 1, 1) },
      maskY: { value: -1e4 },
      maskSoft: { value: 0.001 },
      tint: { value: new THREE.Color(1, 1, 1) },
    },
    vertexShader: textVert,
    fragmentShader: textFrag,
    transparent: true,
    depthWrite: false,
  });
}

export interface TextOptions {
  /** 世界坐标里的字高 */
  size: number;
  weight?: number;
  color?: string;
  /** 两色渐变（上→下），优先于 color */
  gradient?: [string, string];
  /** 字间距，以字号为单位 */
  spacing?: number;
  /** CSS font-family，缺省为系统黑体 */
  family?: string;
  /** 扫光强度倍数（画面风格决定，浅色风格为 0） */
  sweepGain?: number;
  italic?: boolean;
  /** 下划线（跟着每个字切开，逐字动画时下划线也一段一段出现） */
  underline?: boolean;
}

/** canvas 用的字体串 */
const fontString = (o: TextOptions, px: number) => `${o.italic ? 'italic ' : ''}${o.weight ?? 700} ${px}px ${o.family ?? FONT_STACK}`;

/**
 * 一行文字。整行画进一张贴图，但每个字是一个独立的面片（UV 切片），
 * 这样可以逐字做动画，而渐变在整行上是连续的。
 */
export class TextLine {
  group = new THREE.Group();
  chars: { mesh: THREE.Mesh; mat: THREE.ShaderMaterial; baseX: number }[] = [];
  width = 0;
  private tex: THREE.CanvasTexture;
  private sweepGain: number;

  constructor(text: string, o: TextOptions) {
    const px = 160;
    const spacing = (o.spacing ?? 0) * px;
    const font = fontString(o, px);
    this.sweepGain = o.sweepGain ?? 1;
    const c = document.createElement('canvas');
    const ctx = c.getContext('2d')!;
    ctx.font = font;
    const glyphs = Array.from(text || ' ');
    const widths = glyphs.map((g) => ctx.measureText(g).width + spacing);
    const total = Math.max(1, widths.reduce((a, b) => a + b, 0));
    // 斜体的最后一个字会向右探出去，贴图右边多留一点，算在最后一个字的面片里
    const tail = o.italic ? px * 0.25 : 0;
    const span = total + tail;
    const h = Math.round(px * 1.35);
    c.width = Math.ceil(span);
    c.height = h;
    ctx.font = font;
    ctx.textBaseline = 'middle';
    if (o.gradient) {
      const g = ctx.createLinearGradient(0, h * 0.15, 0, h * 0.85);
      g.addColorStop(0, o.gradient[0]);
      g.addColorStop(1, o.gradient[1]);
      ctx.fillStyle = g;
    } else ctx.fillStyle = o.color ?? '#ffffff';
    let x = 0;
    glyphs.forEach((g, i) => {
      ctx.fillText(g, x + spacing / 2, h / 2);
      x += widths[i];
    });
    if (o.underline) ctx.fillRect(0, h / 2 + px * 0.42, total, Math.max(2, px * 0.06));
    this.tex = canvasTexture(c);

    const scale = o.size / px;
    this.width = total * scale;
    let cx = -this.width / 2;
    let u = 0;
    glyphs.forEach((_, i) => {
      const own = widths[i] + (i === glyphs.length - 1 ? tail : 0);
      const w = own * scale;
      const geo = new THREE.PlaneGeometry(w, h * scale);
      const u0 = u / span, u1 = (u + own) / span;
      const uv = geo.attributes.uv as THREE.BufferAttribute;
      for (let k = 0; k < uv.count; k++) uv.setX(k, uv.getX(k) === 0 ? u0 : u1);
      const mat = makeTextMaterial(this.tex);
      const mesh = new THREE.Mesh(geo, mat);
      const baseX = cx + w / 2;
      mesh.position.x = baseX;
      this.group.add(mesh);
      this.chars.push({ mesh, mat, baseX });
      cx += widths[i] * scale;
      u += widths[i];
    });
    // 让入场动画的"逐字"预设能找到每个字
    this.group.userData.motionUnits = this.chars.map((ch) => ch.mesh);
    // 一行字的高是字号的多少倍（拆成自由元素时由此量出字号，见 ElementSlots.textLineRects）
    this.group.userData.textEm = 1.35;
  }

  /** 统一设置扫光位置（世界坐标 x）和强度。强度乘上画面风格的扫光倍数（浅色风格为 0，不扫） */
  sweep(x: number, strength: number) {
    this.shine(x, strength * this.sweepGain);
  }

  /**
   * 指定颜色的扫光，不受画面风格的扫光倍数影响：发布会大字这类"扫光就是主角"的效果用它，
   * 浅色风格上用主题色的光，深色风格上用白光。
   */
  shine(x: number, strength: number, color?: THREE.Color) {
    for (const ch of this.chars) {
      ch.mat.uniforms.sweepX.value = x;
      ch.mat.uniforms.sweepStrength.value = strength;
      if (color) ch.mat.uniforms.sweepColor.value.copy(color);
    }
  }

  /** 遮罩：世界坐标 y 以下的部分不显示（y = -Infinity 时全部显示） */
  mask(y: number, soft = 0.02) {
    for (const ch of this.chars) {
      ch.mat.uniforms.maskY.value = Number.isFinite(y) ? y : -1e4;
      ch.mat.uniforms.maskSoft.value = Math.max(0.001, soft);
    }
  }

  setOpacity(a: number) {
    for (const ch of this.chars) ch.mat.uniforms.opacity.value = a;
  }

  /** 逐字入场：每个字从下方升起、淡入 */
  revealRise(t: number, start: number, stagger = 0.06, dur = 0.8, rise = 0.35) {
    this.chars.forEach((ch, i) => {
      const k = easeOutCubic(seg(t, start + i * stagger, dur));
      ch.mesh.position.y = (1 - k) * -rise;
      ch.mesh.position.x = ch.baseX;
      ch.mat.uniforms.opacity.value = k;
      const s = lerp(1.25, 1, k);
      ch.mesh.scale.set(s, s, 1);
    });
  }
}

/**
 * 文字自动换行（逐字切分，适配中文）。句号、逗号这类不能放在行首的标点挂在上一行末尾；
 * 英文单词和数字不从中间拆开（单词比一整行还长时才拆）。
 */
export function wrapText(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  return wrapBy(text, maxW, (s) => ctx.measureText(s).width);
}

/** 同 wrapText，宽度由 measure 给出（例如带字间距的 TextLine 排法，见 measureLine） */
export function wrapBy(text: string, maxW: number, measure: (s: string) => number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const ch of Array.from(text)) {
    if (ch === '\n') { lines.push(line); line = ''; continue; }
    if (measure(line + ch) <= maxW || !line) { line += ch; continue; }
    if (NO_LINE_START.test(ch)) { line += ch; continue; }
    const chars = Array.from(line);
    let start = chars.length;
    if (WORD.test(ch)) while (start > 0 && WORD.test(chars[start - 1])) start--;
    if (start > 0 && start < chars.length) {
      lines.push(chars.slice(0, start).join('').trimEnd());
      line = chars.slice(start).join('') + ch;
    } else {
      lines.push(line);
      line = ch === ' ' ? '' : ch;
    }
  }
  if (line) lines.push(line);
  return lines;
}

/**
 * 按字宽折行（宽度已经量好，例如富文本里每个字的字号、字体都可能不同）。规则同 wrapBy：
 * 不能放在行首的标点挂在上一行末尾，英文单词和数字不从中间拆开（单词比一整行还长时才拆）。
 * 返回每一行第一个字的序号（第一行总是 0）；行末的空格不占宽度，由调用方去掉。
 */
export function wrapGlyphs(chars: readonly string[], widths: readonly number[], maxW: number): number[] {
  const starts = [0];
  let lineStart = 0, lineW = 0;
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i], w = widths[i];
    if (lineW + w <= maxW || i === lineStart || ch === ' ' || NO_LINE_START.test(ch)) { lineW += w; continue; }
    // 放不下：往前找单词的开头，整个单词挪到下一行
    let cut = i;
    if (WORD.test(ch)) while (cut > lineStart && WORD.test(chars[cut - 1])) cut--;
    if (cut === lineStart) cut = i;
    starts.push(cut);
    lineStart = cut;
    lineW = 0;
    for (let k = cut; k <= i; k++) lineW += widths[k];
  }
  return starts;
}

// ---------- 多行文字：自动折行，每行一个 TextLine ----------

let measureCtx: CanvasRenderingContext2D | null = null;

/** 一行文字按 TextLine 的排法占多宽（世界单位） */
export function measureLine(text: string, o: TextOptions): number {
  const px = 160;
  measureCtx ??= document.createElement('canvas').getContext('2d')!;
  measureCtx.font = fontString(o, px);
  const spacing = (o.spacing ?? 0) * px;
  let w = 0;
  for (const g of Array.from(text || ' ')) w += measureCtx.measureText(g).width + spacing;
  return (w * o.size) / px;
}

/** 行首不能出现的标点（中文排版的"避头"） */
const NO_LINE_START = /^[，。、：；！？,.;:!?）」』》%]/;
/** 在这些字符后面断行最自然 */
const GOOD_BREAK_AFTER = /[\s，。、：；！？,;:!?·—\-/）」』》]/;
const WORD = /[A-Za-z0-9.%+#]/;

/**
 * 把一段文字折成不超过 maxLines 行，每行不超过 maxW（世界单位）。
 * 尽量让各行等宽，优先在空格、标点后断开，不拆英文单词和数字。
 * 放不下时返回 maxLines 行（调用方再整体缩小）。
 * 用户自己换了行（多行输入框里按回车）时按用户的断行，超出 maxLines 的部分并进最后一行。
 */
export function breakLines(text: string, maxW: number, maxLines: number, measure: (s: string) => number): string[] {
  const manual = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (manual.length > 1) {
    const n = Math.max(1, maxLines);
    return manual.length <= n ? manual : [...manual.slice(0, n - 1), manual.slice(n - 1).join(' ')];
  }
  const clean = text.trim();
  if (maxLines <= 1 || measure(clean) <= maxW) return [clean];
  const chars = Array.from(clean);
  const widths = chars.map((c) => measure(c));
  const total = widths.reduce((a, b) => a + b, 0);
  let best: string[] = [clean];
  for (let n = 2; n <= maxLines; n++) {
    const lines: string[] = [];
    let from = 0;
    for (let k = 1; k < n; k++) {
      const target = (total * k) / n;
      let acc = 0, cut = from;
      for (let i = 0; i < chars.length; i++) {
        acc += widths[i];
        if (acc >= target) { cut = i + 1; break; }
      }
      cut = Math.max(cut, from + 1);
      // 在目标位置附近找最好的断点：标点、空格后面优先，其次不拆单词
      let pick = -1, pickScore = Infinity;
      for (let c = Math.max(from + 1, cut - 6); c <= Math.min(chars.length - 1, cut + 6); c++) {
        const prev = chars[c - 1], next = chars[c];
        if (NO_LINE_START.test(next)) continue;
        if (WORD.test(prev) && WORD.test(next)) continue;
        const score = Math.abs(c - cut) + (GOOD_BREAK_AFTER.test(prev) ? -3 : 0);
        if (score < pickScore) { pick = c; pickScore = score; }
      }
      const at = pick > 0 ? pick : cut;
      lines.push(chars.slice(from, at).join('').trim());
      from = at;
    }
    lines.push(chars.slice(from).join('').trim());
    best = lines.filter(Boolean);
    if (best.every((l) => measure(l) <= maxW)) return best;
  }
  return best;
}

export interface TextBlockOptions extends TextOptions {
  /** 最宽多少（世界单位）。放不下时先折行，折到 maxLines 行还放不下就整体缩小 */
  maxWidth: number;
  maxLines?: number;
  /** 行距，以字号为单位 */
  lineHeight?: number;
  align?: 'left' | 'center' | 'right';
}

/**
 * 多行文字（标题、名字这类需要逐字动画的大字）。group 的原点在整块文字的中心，
 * width / height 是缩放后的实际大小。
 */
export class TextBlock {
  group = new THREE.Group();
  lines: TextLine[];
  width: number;
  height: number;

  constructor(text: string, o: TextBlockOptions) {
    const texts = breakLines(text, o.maxWidth, o.maxLines ?? 2, (s) => measureLine(s, o));
    this.lines = texts.map((s) => new TextLine(s, o));
    const raw = Math.max(...this.lines.map((l) => l.width));
    const scale = raw > o.maxWidth ? o.maxWidth / raw : 1;
    const lh = o.size * (o.lineHeight ?? 1.25);
    const n = this.lines.length;
    this.lines.forEach((l, i) => {
      const x = o.align === 'left' ? (l.width - raw) / 2 : o.align === 'right' ? (raw - l.width) / 2 : 0;
      l.group.position.set(x, ((n - 1) / 2 - i) * lh, 0);
      this.group.add(l.group);
    });
    this.group.scale.setScalar(scale);
    this.width = raw * scale;
    this.height = ((n - 1) * lh + o.size) * scale;
  }

  /** 逐字升起，下一行接着上一行开始 */
  revealRise(t: number, start: number, stagger = 0.06, dur = 0.8, rise = 0.35) {
    let s = start;
    for (const l of this.lines) {
      l.revealRise(t, s, stagger, dur, rise);
      s += Math.min(l.chars.length * stagger, 0.5);
    }
  }

  sweep(x: number, strength: number) {
    for (const l of this.lines) l.sweep(x, strength);
  }

  shine(x: number, strength: number, color?: THREE.Color) {
    for (const l of this.lines) l.shine(x, strength, color);
  }

  setOpacity(a: number) {
    for (const l of this.lines) l.setOpacity(a);
  }
}
