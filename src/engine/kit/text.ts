import * as THREE from 'three';
import { canvasTexture } from './canvas';
import { seg, lerp, easeOutCubic } from './easing';
import { SANS_STACK } from '../../core/fonts/catalog';

/** 系统黑体。效果里请优先用 ctx.style 给的字体（跟随画面风格） */
export const FONT_STACK = SANS_STACK;

// ---------- 文字：带"扫光"的着色器材质 ----------

const textVert = /* glsl */ `
  varying vec2 vUv;
  varying float vWorldX;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldX = wp.x;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }`;
const textFrag = /* glsl */ `
  uniform sampler2D map;
  uniform float opacity;
  uniform float sweepX;
  uniform float sweepStrength;
  uniform vec3 tint;
  varying vec2 vUv;
  varying float vWorldX;
  void main() {
    vec4 c = texture2D(map, vUv);
    float band = exp(-pow((vWorldX - sweepX) / 0.55, 2.0));
    c.rgb = c.rgb * tint + vec3(band * sweepStrength);
    gl_FragColor = vec4(c.rgb, c.a * opacity);
  }`;

export function makeTextMaterial(map: THREE.Texture) {
  return new THREE.ShaderMaterial({
    uniforms: {
      map: { value: map },
      opacity: { value: 1 },
      sweepX: { value: -100 },
      sweepStrength: { value: 0 },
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
}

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
    const font = `${o.weight ?? 700} ${px}px ${o.family ?? FONT_STACK}`;
    this.sweepGain = o.sweepGain ?? 1;
    const c = document.createElement('canvas');
    const ctx = c.getContext('2d')!;
    ctx.font = font;
    const glyphs = Array.from(text || ' ');
    const widths = glyphs.map((g) => ctx.measureText(g).width + spacing);
    const total = Math.max(1, widths.reduce((a, b) => a + b, 0));
    const h = Math.round(px * 1.35);
    c.width = Math.ceil(total);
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
    this.tex = canvasTexture(c);

    const scale = o.size / px;
    this.width = total * scale;
    let cx = -this.width / 2;
    let u = 0;
    glyphs.forEach((_, i) => {
      const w = widths[i] * scale;
      const geo = new THREE.PlaneGeometry(w, h * scale);
      const u0 = u / total, u1 = (u + widths[i]) / total;
      const uv = geo.attributes.uv as THREE.BufferAttribute;
      for (let k = 0; k < uv.count; k++) uv.setX(k, uv.getX(k) === 0 ? u0 : u1);
      const mat = makeTextMaterial(this.tex);
      const mesh = new THREE.Mesh(geo, mat);
      const baseX = cx + w / 2;
      mesh.position.x = baseX;
      this.group.add(mesh);
      this.chars.push({ mesh, mat, baseX });
      cx += w;
      u += widths[i];
    });
    // 让入场动画的"逐字"预设能找到每个字
    this.group.userData.motionUnits = this.chars.map((ch) => ch.mesh);
  }

  /** 统一设置扫光位置（世界坐标 x）和强度 */
  sweep(x: number, strength: number) {
    for (const ch of this.chars) {
      ch.mat.uniforms.sweepX.value = x;
      ch.mat.uniforms.sweepStrength.value = strength * this.sweepGain;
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

/** 文字自动换行（逐字切分，适配中文） */
export function wrapText(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const ch of Array.from(text)) {
    if (ch === '\n') { lines.push(line); line = ''; continue; }
    if (ctx.measureText(line + ch).width > maxW && line) { lines.push(line); line = ch; }
    else line += ch;
  }
  if (line) lines.push(line);
  return lines;
}
