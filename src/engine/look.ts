import * as THREE from 'three';
import type { ColorValue, Theme } from '../core/model/types';
import { resolveLook, type LookColor, type LookDef } from '../core/looks/catalog';
import { fontStack, nearestWeight, requireFont, type FontDef } from '../core/fonts/catalog';
import { TextBlock, TextLine, makeTextMaterial, wrapText, type TextOptions } from './kit/text';
import { canvasTexture } from './kit/canvas';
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

  /**
   * 自由元素的颜色（CSS）：#rrggbb 原样返回，风格颜色名（见 core/objects/colors.ts）按这个风格解释。
   * 标题色在这里取渐变的上端，文字要用整条渐变时用 textPaint。
   */
  color(value: ColorValue): string {
    switch (value) {
      case 'accent': return this.css('accent');
      case 'heading': return this.def.text.heading[0];
      case 'body': return this.def.text.body;
      case 'muted': return this.def.text.muted;
      case 'surface': return this.def.surface.fill;
      case 'background': return this.def.background.top;
      default: return value;
    }
  }

  /** 文字的颜色：标题色用风格的标题渐变（和效果里的标题一模一样），其余是纯色 */
  textPaint(value: ColorValue): { color?: string; gradient?: [string, string] } {
    return value === 'heading' ? { gradient: this.def.text.heading } : { color: this.color(value) };
  }

  /** 自由元素选的字体：'heading' / 'body' 跟随风格（字重也跟随），否则是字体目录里的字体，常规字重 */
  fontChoice(choice: string): { def: FontDef; weight: number } {
    if (choice === 'heading') return { def: this.headingFont, weight: this.headingWeight };
    if (choice === 'body') return { def: this.bodyFont, weight: this.bodyWeight };
    return { def: requireFont(choice), weight: 400 };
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

  /**
   * 多行标题：太长时在 maxWidth 内自动折成最多 maxLines 行（尽量等宽、在标点处断开），
   * 还放不下就整体缩小。对齐跟随风格，可以用 align 覆盖。
   */
  headingBlock(text: string, size: number, maxWidth: number, o: { maxLines?: number; align?: 'left' | 'center' | 'right'; gradient?: [string, string]; color?: string } = {}): TextBlock {
    return new TextBlock(text, {
      size,
      weight: this.headingWeight,
      gradient: o.color ? undefined : o.gradient ?? this.def.text.heading,
      color: o.color,
      spacing: this.def.fonts.spacing,
      family: fontStack(this.headingFont),
      sweepGain: this.def.sweep,
      maxWidth,
      maxLines: o.maxLines ?? 2,
      lineHeight: 1.22,
      align: o.align ?? (this.def.align === 'left' ? 'left' : 'center'),
    });
  }

  /** 多行正文（名字、短句这类需要逐字动画的字），规则同 headingBlock */
  textBlock(text: string, size: number, maxWidth: number, o: { role?: TextRole; color?: string; weight?: number; display?: boolean; maxLines?: number; align?: 'left' | 'center' | 'right'; spacing?: number } = {}): TextBlock {
    const f = this.fontOf(o.display ? 'display' : 'body');
    return new TextBlock(text, {
      size,
      weight: o.weight === undefined ? f.weight : nearestWeight(f.def, o.weight),
      color: o.color ?? this.textColor(o.role ?? 'body'),
      spacing: o.spacing ?? 0,
      family: fontStack(f.def),
      sweepGain: this.def.sweep,
      maxWidth,
      maxLines: o.maxLines ?? 2,
      lineHeight: 1.35,
      align: o.align ?? 'center',
    });
  }

  /**
   * 一段正文（说明、描述、功能列表），画成一张贴图，按 maxWidth 自动折行。
   * 超过 maxLines 行时最后一行以省略号结尾。返回的平面中心是整段文字的中心。
   */
  paragraph(text: string, size: number, maxWidth: number, o: { role?: TextRole; color?: string; weight?: number; maxLines?: number; lineHeight?: number; align?: 'left' | 'center' | 'right' } = {}) {
    const PX = 220; // 每个舞台单位多少像素
    const fontPx = Math.round(size * PX);
    const font = this.font('body', fontPx, o.weight);
    const c = document.createElement('canvas');
    const g = c.getContext('2d')!;
    g.font = font;
    let lines = wrapText(g, text, maxWidth * PX);
    const maxLines = o.maxLines ?? 6;
    if (lines.length > maxLines) {
      lines = lines.slice(0, maxLines);
      let last = lines[maxLines - 1];
      while (last && g.measureText(last + '…').width > maxWidth * PX) last = Array.from(last).slice(0, -1).join('');
      lines[maxLines - 1] = last + '…';
    }
    const lh = fontPx * (o.lineHeight ?? 1.55);
    const w = Math.max(1, ...lines.map((l) => g.measureText(l).width));
    c.width = Math.ceil(w) + 8;
    c.height = Math.ceil(lh * Math.max(1, lines.length));
    g.font = font;
    g.fillStyle = o.color ?? this.textColor(o.role ?? 'body');
    g.textBaseline = 'middle';
    const align = o.align ?? 'left';
    g.textAlign = align;
    const x = align === 'left' ? 4 : align === 'right' ? c.width - 4 : c.width / 2;
    lines.forEach((l, i) => g.fillText(l, x, lh * (i + 0.5)));
    const width = c.width / PX, height = c.height / PX;
    const mat = new THREE.MeshBasicMaterial({ map: canvasTexture(c), transparent: true, depthWrite: false });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), mat);
    return { mesh, mat, width, height, lines: lines.length };
  }

  /**
   * 图片面板：把图片按 cover（裁满）或 contain（完整放下）放进 w × h 的圆角框。
   * 没有图片时画一个跟随风格的占位，提示用户上传。radius 是圆角（舞台单位），
   * hintAt 是占位图标的位置（0～1 的比例，默认居中），避开压在图上的文字；
   * hintSize 是占位图标的大小倍数；dark 强制用深色占位（上面压白字的大图，浅色风格里也要看得清字）。
   */
  imagePanel(img: HTMLImageElement | undefined, w: number, h: number, o: { radius?: number; fit?: 'cover' | 'contain'; hint?: string; border?: boolean; hintAt?: [number, number]; hintSize?: number; dark?: boolean } = {}) {
    const PX = Math.min(300, 2048 / Math.max(w, h));
    const W = Math.round(w * PX), H = Math.round(h * PX);
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const g = c.getContext('2d')!;
    const r = (o.radius ?? 0.12) * PX;
    roundRect(g, 0, 0, W, H, r);
    g.save();
    g.clip();
    const dark = o.dark ?? this.tone === 'dark';
    if (img) {
      const iw = img.naturalWidth, ih = img.naturalHeight;
      const k = o.fit === 'contain' ? Math.min(W / iw, H / ih) : Math.max(W / iw, H / ih);
      g.drawImage(img, (W - iw * k) / 2, (H - ih * k) / 2, iw * k, ih * k);
    } else {
      const bg = g.createLinearGradient(0, 0, W, H);
      const tint = dark ? this.accent.clone().multiplyScalar(0.45) : this.accent.clone().lerp(new THREE.Color(1, 1, 1), 0.78);
      bg.addColorStop(0, dark ? '#1a1c23' : '#f4f4f6');
      bg.addColorStop(1, '#' + tint.getHexString());
      g.fillStyle = bg;
      g.fillRect(0, 0, W, H);
      // 简笔"图片"图标 + 提示文字
      const s = Math.min(W, H) * 0.16 * (o.hintSize ?? 1);
      const [hx, hy] = o.hintAt ?? [0.5, 0.5];
      const cx = W * hx, cy = H * hy - s * 0.35;
      g.strokeStyle = dark ? 'rgba(255,255,255,0.55)' : 'rgba(0,0,0,0.28)';
      g.lineWidth = Math.max(2, s * 0.06);
      roundRect(g, cx - s, cy - s * 0.72, s * 2, s * 1.44, s * 0.18);
      g.stroke();
      g.beginPath();
      g.moveTo(cx - s * 0.75, cy + s * 0.45);
      g.lineTo(cx - s * 0.2, cy - s * 0.15);
      g.lineTo(cx + s * 0.15, cy + s * 0.2);
      g.lineTo(cx + s * 0.4, cy - s * 0.02);
      g.lineTo(cx + s * 0.75, cy + s * 0.45);
      g.stroke();
      g.beginPath();
      g.arc(cx + s * 0.42, cy - s * 0.35, s * 0.12, 0, Math.PI * 2);
      g.stroke();
      g.fillStyle = dark ? 'rgba(255,255,255,0.7)' : this.def.text.muted;
      g.font = this.font('body', Math.max(18, s * 0.32), 500);
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(o.hint ?? '在右侧上传图片', cx, cy + s * 1.15);
    }
    g.restore();
    if (o.border !== false) {
      g.strokeStyle = dark ? 'rgba(255,255,255,0.16)' : 'rgba(0,0,0,0.08)';
      g.lineWidth = 3;
      roundRect(g, 1.5, 1.5, W - 3, H - 3, r);
      g.stroke();
    }
    const mat = new THREE.MeshBasicMaterial({ map: canvasTexture(c), transparent: true, depthWrite: false, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    return { mesh, mat };
  }

  /**
   * 风格化卡片（玻璃 / 实色 / 描边，跟随风格）：w × h 是卡片本身的大小（舞台单位），
   * draw 在卡片的内容区里画字，box 是内容区（像素），px 是每舞台单位的像素数。
   */
  card(w: number, h: number, draw: (g: CanvasRenderingContext2D, box: { x: number; y: number; w: number; h: number }, px: number) => void, o: { radius?: number; bar?: 'top' | 'left' } = {}) {
    const PX = Math.min(280, 2400 / Math.max(w, h));
    const PAD = 28;
    const cw = Math.round(w * PX), ch = Math.round(h * PX);
    const c = document.createElement('canvas');
    c.width = cw + PAD * 2; c.height = ch + PAD * 2;
    const g = c.getContext('2d')!;
    this.paintSurface(g, c.width, c.height, { radius: (o.radius ?? 0.16) * PX, pad: PAD, bar: o.bar ?? 'top' });
    draw(g, this.surfaceInset(c.width, c.height, PAD), PX);
    const mat = new THREE.MeshBasicMaterial({ map: canvasTexture(c), transparent: true, depthWrite: false, side: THREE.DoubleSide });
    // 贴图含投影留白，平面按像素比例放大，卡片本身的大小保持 w × h
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(c.width / PX, c.height / PX), mat);
    return { mesh, mat };
  }

  /**
   * 每帧可以重写内容的一行字（滚动的数字）。sample 是最长时的内容，用来定贴图宽度；
   * draw(s) 重画。align 决定内容变短时贴在哪一边。width 是 sample 的显示宽度（舞台单位）。
   */
  liveText(sample: string, size: number, o: { color?: string; role?: TextRole; weight?: number; align?: 'left' | 'center' | 'right'; unit?: { text: string; color: string; scale: number } } = {}) {
    const px = 200;
    const c = document.createElement('canvas');
    const g = c.getContext('2d')!;
    const font = this.font('display', px, o.weight ?? 800);
    const unitFont = o.unit ? this.font('display', px * o.unit.scale, o.weight ?? 800) : '';
    g.font = font;
    const unitW = o.unit ? (g.font = unitFont, g.measureText(o.unit.text).width + px * 0.12) : 0;
    g.font = font;
    const contentW = g.measureText(sample).width + unitW;
    c.width = Math.ceil(contentW + px * 0.3);
    c.height = Math.round(px * 1.3);
    const tex = canvasTexture(c);
    const mat = makeTextMaterial(tex);
    const k = size / px;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(c.width * k, c.height * k), mat);
    const color = o.color ?? this.textColor(o.role ?? 'ink');
    const align = o.align ?? 'center';
    const draw = (s: string) => {
      g.clearRect(0, 0, c.width, c.height);
      g.textBaseline = 'alphabetic';
      const base = c.height * 0.78;
      g.font = font;
      const w = g.measureText(s).width + unitW;
      const x0 = align === 'left' ? px * 0.15 : align === 'right' ? c.width - px * 0.15 - w : (c.width - w) / 2;
      g.fillStyle = color;
      g.fillText(s, x0, base);
      if (o.unit) {
        g.font = unitFont;
        g.fillStyle = o.unit.color;
        g.fillText(o.unit.text, x0 + w - unitW + px * 0.12, base);
      }
      tex.needsUpdate = true;
    };
    draw(sample);
    /** 内容左边缘到贴图左边缘的距离（舞台单位），靠左对齐时用来对齐其他文字 */
    const inset = px * 0.15 * k;
    return { mesh, mat, draw, width: contentW * k, height: size, inset };
  }

  /** 主题色的实心平面（色条、色块、分隔线），浅色风格普通混合，深色风格叠加发光 */
  accentPlane(w: number, h: number, o: { color?: THREE.Color; opacity?: number } = {}) {
    const mat = new THREE.MeshBasicMaterial({ color: o.color ?? this.accent, transparent: true, opacity: o.opacity ?? 1, depthWrite: false, blending: this.blending });
    return { mesh: new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat), mat };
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
