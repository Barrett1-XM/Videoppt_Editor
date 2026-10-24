import * as THREE from 'three';
import type { Theme } from '../core/model/types';
import { resolveLook, type LookColor, type LookDef } from '../core/looks/catalog';
import { fontStack, nearestWeight, requireFont, type FontDef } from '../core/fonts/catalog';
import { TextLine, type TextOptions } from './kit/text';
import { makeGlow } from './kit/glow';
import { makeBackdrop, type BackdropPart } from './kit/backdrop';
import { roundRect } from './kit/canvas';

/** 标题靠左时的左边距（舞台坐标：画面宽约 11.2，左边缘约 -5.6） */
const LEFT_EDGE = -4.9;

type TextRole = 'body' | 'muted' | 'accent' | 'ink';
type FontRole = 'heading' | 'body' | 'display';

/**
 * 画面风格在渲染端的样子：把 core/looks 的纯数据翻译成颜色、字体、混合方式，
 * 并提供效果常用的"按风格造东西"的方法（标题、正文、光晕、背景装饰、对齐）。
 * 效果不要自己写死颜色和字体，都从这里拿，换风格时整页一起变。
 */
export class LookStyle {
  readonly def: LookDef;
  readonly accent: THREE.Color;
  /** 和背景反差最大的颜色（深色风格是白，浅色风格是标题色） */
  readonly ink: THREE.Color;
  /** 深色风格用叠加发光；浅色风格用普通混合 */
  readonly additive: boolean;
  readonly blending: THREE.Blending;
  readonly headingFont: FontDef;
  readonly bodyFont: FontDef;
  readonly headingWeight: number;
  readonly bodyWeight: number;

  constructor(theme: Theme) {
    this.def = resolveLook(theme);
    this.accent = new THREE.Color(theme.accent);
    this.additive = this.def.tone === 'dark';
    this.blending = this.additive ? THREE.AdditiveBlending : THREE.NormalBlending;
    this.ink = new THREE.Color(this.additive ? '#ffffff' : this.def.text.heading[0]);
    this.headingFont = requireFont(this.def.fonts.heading);
    this.bodyFont = requireFont(this.def.fonts.body);
    this.headingWeight = nearestWeight(this.headingFont, this.def.fonts.headingWeight);
    this.bodyWeight = nearestWeight(this.bodyFont, this.def.fonts.bodyWeight);
  }

  get tone() { return this.def.tone; }
  get align() { return this.def.align; }

  /** 解析风格里的颜色（'accent' = 主题色），返回 CSS 颜色 */
  css(c: LookColor): string {
    return c === 'accent' ? '#' + this.accent.getHexString() : c;
  }

  /** 文字颜色（CSS） */
  textColor(role: TextRole): string {
    switch (role) {
      case 'body': return this.def.text.body;
      case 'muted': return this.def.text.muted;
      case 'ink': return '#' + this.ink.getHexString();
      case 'accent': return '#' + this.accentText().getHexString();
    }
  }

  /** 适合当文字的主题色：深色背景上提亮一点，浅色背景上压暗一点，保证看得清 */
  accentText(): THREE.Color {
    return this.accent.clone().lerp(new THREE.Color(this.additive ? 0xffffff : 0x000000), this.additive ? 0.35 : 0.15);
  }

  /**
   * 字体和缺省字重。display 是大数字、日期这类"展示文字"：和标题同一种字体，
   * 但标题是书法字体时改用正文字体（毛笔写的数字不好认）。
   */
  private fontOf(role: FontRole): { def: FontDef; weight: number } {
    if (role === 'heading' || (role === 'display' && this.headingFont.kind !== 'brush')) return { def: this.headingFont, weight: this.headingWeight };
    return { def: this.bodyFont, weight: role === 'display' ? nearestWeight(this.bodyFont, 700) : this.bodyWeight };
  }

  /** canvas 用的字体串；weight 是想要的粗细，会换成这个字体最接近的字重 */
  font(role: FontRole, px: number, weight?: number): string {
    const f = this.fontOf(role);
    return `${weight === undefined ? f.weight : nearestWeight(f.def, weight)} ${px}px ${fontStack(f.def)}`;
  }

  /** 柱子这类实体的材质：深色风格有光泽、会发光（highlight），浅色风格是扁平色块 */
  solidMaterial(color: THREE.Color, highlight = 0.15) {
    return this.additive
      ? new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: highlight, roughness: 0.4, metalness: 0.2, transparent: true })
      : new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.72, roughness: 1, metalness: 0, transparent: true });
  }

  /** 淡入淡出、黑场转场淡向的颜色（sRGB 0～1）：深色风格是黑，浅色风格是底色 */
  fadeColor(): [number, number, number] {
    if (this.additive) return [0, 0, 0];
    const rgb = new THREE.Color(this.def.background.top).getRGB({ r: 0, g: 0, b: 0 }, THREE.SRGBColorSpace);
    return [rgb.r, rgb.g, rgb.b];
  }

  /** 背景贴图：上 → 下渐变，加一团中上方的柔光 */
  backgroundTexture(): THREE.Texture {
    const W = 512, H = 288;
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const g = c.getContext('2d')!;
    const lin = g.createLinearGradient(0, 0, 0, H);
    lin.addColorStop(0, this.def.background.top);
    lin.addColorStop(1, this.def.background.bottom);
    g.fillStyle = lin;
    g.fillRect(0, 0, W, H);
    const glow = this.def.background.glow;
    if (glow) {
      const rad = g.createRadialGradient(W / 2, H * 0.38, 0, W / 2, H * 0.38, W * 0.55);
      const col = new THREE.Color(this.css(glow)).getRGB({ r: 0, g: 0, b: 0 }, THREE.SRGBColorSpace);
      const rgb = `${Math.round(col.r * 255)},${Math.round(col.g * 255)},${Math.round(col.b * 255)}`;
      rad.addColorStop(0, `rgba(${rgb},${this.additive ? 0.22 : 0.3})`);
      rad.addColorStop(1, `rgba(${rgb},0)`);
      g.fillStyle = rad;
      g.fillRect(0, 0, W, H);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  /**
   * 在 canvas 上画一张风格化的卡片（玻璃、实色、描边）。会留出 pad 像素给投影，
   * 所以卡片实际画在 (pad, pad) 到 (w - pad, h - pad)。bar 是主题色色条的位置。
   */
  paintSurface(g: CanvasRenderingContext2D, w: number, h: number, o: { radius: number; pad: number; bar: 'top' | 'left' }) {
    const s = this.def.surface;
    const { radius: r, pad } = o;
    const x = pad, y = pad, cw = w - pad * 2, ch = h - pad * 2;
    const accent = this.css('accent');
    g.save();
    if (s.kind === 'glass') {
      roundRect(g, x, y, cw, ch, r);
      const bg = g.createLinearGradient(0, y, 0, y + ch);
      bg.addColorStop(0, s.fill);
      bg.addColorStop(1, 'rgba(255,255,255,0.012)');
      g.fillStyle = bg;
      g.fill();
      const border = g.createLinearGradient(x, y, x + cw, y + ch);
      border.addColorStop(0, this.css(s.border));
      border.addColorStop(0.5, 'rgba(255,255,255,0.15)');
      border.addColorStop(1, 'rgba(255,255,255,0.05)');
      g.strokeStyle = border;
      g.lineWidth = s.borderWidth ?? 4;
      g.stroke();
    } else if (s.kind === 'solid') {
      if (s.shadow === 'hard') {
        roundRect(g, x + 14, y + 14, cw - 14, ch - 14, r);
        g.fillStyle = this.css(s.border);
        g.fill();
        roundRect(g, x, y, cw - 14, ch - 14, r);
      } else {
        if (s.shadow === 'soft') {
          g.shadowColor = 'rgba(20,25,40,0.14)';
          g.shadowBlur = pad * 0.9;
          g.shadowOffsetY = pad * 0.3;
        }
        roundRect(g, x, y, cw, ch, r);
      }
      g.fillStyle = s.fill;
      g.fill();
      g.shadowColor = 'transparent';
      if (s.border === 'accent') {
        g.clip();
        g.fillStyle = accent;
        if (o.bar === 'top') g.fillRect(x, y, cw, 14);
        else g.fillRect(x, y, 14, ch);
      } else if (s.borderWidth) {
        g.strokeStyle = this.css(s.border);
        g.lineWidth = s.borderWidth;
        g.stroke();
      }
    } else {
      roundRect(g, x, y, cw, ch, r);
      g.fillStyle = s.fill;
      g.fill();
      g.strokeStyle = this.css(s.border);
      g.lineWidth = s.borderWidth ?? 3;
      g.stroke();
    }
    g.restore();
  }

  /** 卡片的内容区域（去掉投影留白、错位投影） */
  surfaceInset(w: number, h: number, pad: number) {
    const hard = this.def.surface.kind === 'solid' && this.def.surface.shadow === 'hard' ? 14 : 0;
    return { x: pad, y: pad, w: w - pad * 2 - hard, h: h - pad * 2 - hard };
  }

  /** 标题文字（风格的标题字体、字重、渐变色、字间距、扫光强度） */
  heading(text: string, size: number, o: Partial<TextOptions> = {}): TextLine {
    return new TextLine(text, {
      size,
      weight: this.headingWeight,
      gradient: this.def.text.heading,
      spacing: this.def.fonts.spacing,
      family: fontStack(this.headingFont),
      sweepGain: this.def.sweep,
      ...o,
    });
  }

  /**
   * 正文文字。weight 是"想要的粗细"，会换成正文字体最接近的字重；
   * display 为 true 时用标题字体（大数字、日期这类要和标题同一气质的文字）。
   */
  text(text: string, size: number, o: { role?: TextRole; color?: string; weight?: number; spacing?: number; display?: boolean } = {}): TextLine {
    const f = this.fontOf(o.display ? 'display' : 'body');
    return new TextLine(text, {
      size,
      weight: o.weight === undefined ? f.weight : nearestWeight(f.def, o.weight),
      color: o.color ?? this.textColor(o.role ?? 'body'),
      spacing: o.spacing ?? 0,
      family: fontStack(f.def),
      sweepGain: this.def.sweep,
    });
  }

  /** 光晕：强度跟随风格，浅色风格用普通混合 */
  glow(color: THREE.Color, size: number) {
    return makeGlow(color, size, { gain: this.def.glow, additive: this.additive });
  }

  /** 背景装饰，seed 让每种页面的装饰排布不同；density 是疏密倍数 */
  backdrop(seed: number, density = 1): BackdropPart {
    return makeBackdrop({ kind: this.def.backdrop, seed, density, accent: this.accent, ink: this.ink, additive: this.additive });
  }

  /** 一行宽为 width 的标题按风格对齐时，锚点（中心）的 x */
  alignX(width: number): number {
    return this.def.align === 'left' ? LEFT_EDGE + width / 2 : 0;
  }
}
