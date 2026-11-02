import * as THREE from 'three';
import type { RichText, RunFormat } from '../../core/model/types';
import { fontStack } from '../../core/fonts/catalog';
import { resolveRunFont, runStyle, type ResolvedTextStyle, type RunStyle } from '../../core/objects/text';
import { LIST_INDENT_EM, MARKER_EM, formatOf, listMarkers, plainText } from '../../core/richtext';
import type { LookStyle } from '../look';
import { wrapGlyphs } from '../kit/text';
import { canvasTexture } from '../kit/canvas';
import { ensureFonts } from '../fonts';

/**
 * 富文本的排版和绘制（文本框、形状里的字、表格单元格）。
 *
 * 排版（layoutRich）只算位置：按宽度折行（中文规则同效果里的文字），多级列表的缩进和项目符号，
 * 一行里字号不同时按基线对齐（和网页排版的算法一致，所以画面上打字的输入框和成片对得上）。
 * 绘制有两种：
 * - buildRichText：每行一张贴图、每个字一个面片，逐字入场动画（逐字升起、打字机……）对用户自己打的字也有效；
 * - drawRich：直接画在一张画布上（表格这类整张贴图的元素）。
 * 所有长度都是舞台单位；原点在文字区左上角，y 向下（画布的习惯），buildRichText 再换成三维坐标。
 */

/** 一个字（或一个项目符号）的位置和画法 */
export interface Glyph {
  ch: string;
  /** 左边的 x（相对文字区左边） */
  x: number;
  w: number;
  run: RunPaint;
}

/** 一截文字怎么画 */
export interface RunPaint {
  style: RunStyle;
  family: string;
  weight: number;
  /** 填充：纯色，或者上下两色渐变（风格的标题色） */
  fill: { color: string } | { gradient: [string, string] };
  /** 字体在这个字号下的上下高度（基线以上、以下），量出来的 */
  ascent: number;
  descent: number;
}

export interface LaidLine {
  /** 行顶的 y（相对文字区顶部，向下为正） */
  top: number;
  height: number;
  /** 基线离行顶多远 */
  baseline: number;
  glyphs: Glyph[];
  /** 这一行文字（不含项目符号）的左右范围 */
  left: number;
  right: number;
}

export interface RichLayout {
  lines: LaidLine[];
  width: number;
  height: number;
}

/** 量字用的参考像素（每个舞台单位多少像素），只影响测量精度 */
const MEASURE_PX = 200;
let probe: CanvasRenderingContext2D | null = null;
const measureCtx = () => (probe ??= document.createElement('canvas').getContext('2d')!);

const cssFont = (p: Pick<RunPaint, 'style' | 'family' | 'weight'>, px: number) =>
  `${p.style.italic ? 'italic ' : ''}${p.weight} ${px}px ${p.family}`;

/** 这一截文字的画法（字体、颜色、上下高度） */
function paintOf(base: ResolvedTextStyle, f: RunFormat, style: LookStyle): RunPaint {
  const s = runStyle(base, f, style.def);
  const font = resolveRunFont(s, style.def);
  const textPaint = style.textPaint(s.color);
  const fill = textPaint.gradient ? { gradient: textPaint.gradient } : { color: textPaint.color ?? '#ffffff' };
  const paint: RunPaint = { style: s, family: fontStack(font.def), weight: font.weight, fill, ascent: 0, descent: 0 };
  const g = measureCtx();
  g.font = cssFont(paint, s.size * MEASURE_PX);
  const m = g.measureText('国Hg');
  // 字体本身的上下高度（不是这几个字的）：和网页排版计算行高的依据一致
  const asc = m.fontBoundingBoxAscent ?? m.actualBoundingBoxAscent;
  const desc = m.fontBoundingBoxDescent ?? m.actualBoundingBoxDescent;
  paint.ascent = asc / MEASURE_PX;
  paint.descent = desc / MEASURE_PX;
  return paint;
}

/** 富文本用到的所有字体（加载字体用） */
export function richFonts(rt: RichText, base: ResolvedTextStyle, style: LookStyle) {
  const formats = rt.flatMap((p) => (p.runs.length ? p.runs.map(formatOf) : [{}]));
  const seen = new Map<string, { def: ReturnType<typeof resolveRunFont>['def']; weight: number }>();
  for (const f of formats) {
    const font = resolveRunFont(runStyle(base, f, style.def), style.def);
    seen.set(`${font.def.id}:${font.weight}`, font);
  }
  return [...seen.values()];
}

/** 画字之前确保用到的字体都下载好（文字只在建贴图时画一次） */
export function loadRichFonts(rt: RichText, base: ResolvedTextStyle, style: LookStyle) {
  return ensureFonts(richFonts(rt, base, style), plainText(rt));
}

/**
 * 排版：width 是文字区宽度。空段落保留一行的高度（用户敲了回车就是想要空一行）。
 */
export function layoutRich(rt: RichText, base: ResolvedTextStyle, width: number, style: LookStyle): RichLayout {
  const g = measureCtx();
  const markers = listMarkers(rt);
  const spacing = base.spacing;
  const lines: LaidLine[] = [];
  let y = 0;
  const paints = new Map<string, RunPaint>();
  const paint = (f: RunFormat) => {
    const key = JSON.stringify(f);
    let p = paints.get(key);
    if (!p) paints.set(key, (p = paintOf(base, f, style)));
    return p;
  };

  rt.forEach((para, pi) => {
    // 这一段的"字号"：第一截文字的字号（空段落是它记住的格式），缩进和项目符号按它算
    const head = paint(para.runs[0] ? formatOf(para.runs[0]) : {});
    const em = head.style.size;
    const indent = (para.level ?? 0) * LIST_INDENT_EM * em;
    const marker = markers[pi];
    const textStart = indent + (marker ? MARKER_EM * em : 0);
    const avail = Math.max(em, width - textStart);
    const align = para.align ?? base.align;

    const chars: string[] = [], widths: number[] = [], runs: RunPaint[] = [];
    for (const r of para.runs) {
      const p = paint(formatOf(r));
      g.font = cssFont(p, p.style.size * MEASURE_PX);
      for (const ch of Array.from(r.text)) {
        chars.push(ch);
        widths.push(g.measureText(ch).width / MEASURE_PX + spacing * p.style.size);
        runs.push(p);
      }
    }
    const starts = chars.length ? wrapGlyphs(chars, widths, avail) : [0];
    starts.forEach((from, li) => {
      const to = li + 1 < starts.length ? starts[li + 1] : chars.length;
      let end = to;
      while (end > from && chars[end - 1] === ' ') end--; // 行末的空格不占宽度
      // 一行的高度：每截文字按自己的字号和行距占一块，按基线对齐后取最高最低（网页排版的算法）；
      // 这一段的字号也占一块（空行、只有小字的行不会塌下去）
      const boxes = [head, ...runs.slice(from, end)];
      let above = 0, below = 0;
      for (const p of boxes) {
        const half = (p.style.size * base.lineHeight - (p.ascent + p.descent)) / 2;
        above = Math.max(above, p.ascent + half);
        below = Math.max(below, p.descent + half);
      }
      let lineW = 0;
      for (let k = from; k < end; k++) lineW += widths[k];
      const offset = align === 'center' ? (avail - lineW) / 2 : align === 'right' ? avail - lineW : 0;
      const left = textStart + Math.max(0, offset);
      const glyphs: Glyph[] = [];
      if (marker && li === 0) {
        const mp = head;
        g.font = cssFont(mp, mp.style.size * MEASURE_PX);
        glyphs.push({ ch: marker, x: left - MARKER_EM * em, w: g.measureText(marker).width / MEASURE_PX, run: mp });
      }
      let x = left;
      for (let k = from; k < end; k++) {
        glyphs.push({ ch: chars[k], x, w: widths[k], run: runs[k] });
        x += widths[k];
      }
      lines.push({ top: y, height: above + below, baseline: above, glyphs, left, right: x });
      y += above + below;
    });
    if (pi < rt.length - 1) y += base.paraSpacing * em;
  });
  return { lines, width, height: y };
}

/** 设置画笔：字体、颜色（渐变从行顶到行底） */
function usePaint(g: CanvasRenderingContext2D, p: RunPaint, px: number, top: number, bottom: number) {
  g.font = cssFont(p, p.style.size * px);
  if ('gradient' in p.fill) {
    const grad = g.createLinearGradient(0, top, 0, bottom);
    grad.addColorStop(0, p.fill.gradient[0]);
    grad.addColorStop(1, p.fill.gradient[1]);
    g.fillStyle = grad;
  } else g.fillStyle = p.fill.color;
}

/** 下划线、删除线：跟着每个字画，逐字动画时线也一段一段出现 */
function decorate(g: CanvasRenderingContext2D, gl: Glyph, x: number, baseline: number, px: number) {
  const s = gl.run.style;
  const thick = Math.max(1, s.size * px * 0.06);
  if (s.underline) g.fillRect(x, baseline + s.size * px * 0.12, gl.w * px, thick);
  if (s.strike) g.fillRect(x, baseline - s.size * px * 0.3, gl.w * px, thick);
}

/** 把排好的文字画到画布上：(ox, oy) 是文字区左上角（像素），px 是每个舞台单位多少像素 */
export function drawRich(g: CanvasRenderingContext2D, layout: RichLayout, ox: number, oy: number, px: number) {
  g.save();
  g.textBaseline = 'alphabetic';
  for (const line of layout.lines) {
    const top = oy + line.top * px, base = top + line.baseline * px;
    for (const gl of line.glyphs) {
      const x = ox + gl.x * px;
      usePaint(g, gl.run, px, top, top + line.height * px);
      g.fillText(gl.ch, x, base);
      decorate(g, gl, x, base, px);
    }
  }
  g.restore();
}

/** 每行贴图每个舞台单位的像素：1080p 成片时一个单位约 171 像素，留出推镜头放大的余量 */
const LINE_PX = 320;
/** 一行贴图最宽多少像素 */
const LINE_TEXTURE_MAX = 4096;

export interface RichTextResult {
  /** 原点在文字区中心（三维坐标，y 向上） */
  group: THREE.Group;
  width: number;
  height: number;
  setOpacity(a: number): void;
}

/**
 * 把排好的文字做成三维物体：每行一张贴图，每个字一个面片（UV 切片），登记成逐字动画的单位。
 * 斜体字会向右探出去一点，贴图两边留了余量。
 */
export function buildRichText(layout: RichLayout, opacity = 1): RichTextResult {
  const group = new THREE.Group();
  const materials: THREE.MeshBasicMaterial[] = [];
  const units: THREE.Mesh[] = [];
  for (const line of layout.lines) {
    if (!line.glyphs.length) continue;
    const x0 = Math.min(...line.glyphs.map((gl) => gl.x));
    const x1 = Math.max(...line.glyphs.map((gl) => gl.x + gl.w));
    const pad = line.height * 0.3;
    const spanW = x1 - x0 + pad * 2;
    const px = Math.min(LINE_PX, LINE_TEXTURE_MAX / spanW);
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(2, Math.ceil(spanW * px));
    canvas.height = Math.max(2, Math.ceil(line.height * px));
    const g = canvas.getContext('2d')!;
    g.textBaseline = 'alphabetic';
    const base = line.baseline * px;
    for (const gl of line.glyphs) {
      const x = (gl.x - x0 + pad) * px;
      usePaint(g, gl.run, px, 0, canvas.height);
      g.fillText(gl.ch, x, base);
      decorate(g, gl, x, base, px);
    }
    const tex = canvasTexture(canvas);
    const texW = canvas.width / px, texH = canvas.height / px;
    // 每个字一个面片：横向切出这个字的那一段贴图（第一个和最后一个字带上两边的余量）
    const sorted = [...line.glyphs].sort((a, b) => a.x - b.x);
    sorted.forEach((gl, i) => {
      const from = i === 0 ? 0 : gl.x - x0 + pad;
      const to = i === sorted.length - 1 ? texW : sorted[i + 1].x - x0 + pad;
      if (to <= from) return;
      const geo = new THREE.PlaneGeometry(to - from, texH);
      const uv = geo.attributes.uv as THREE.BufferAttribute;
      for (let k = 0; k < uv.count; k++) uv.setX(k, uv.getX(k) === 0 ? from / texW : to / texW);
      const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity });
      const mesh = new THREE.Mesh(geo, mat);
      // 三维坐标：文字区中心为原点，y 向上
      mesh.position.set(x0 - pad + (from + to) / 2 - layout.width / 2, layout.height / 2 - (line.top + texH / 2), 0);
      group.add(mesh);
      materials.push(mat);
      units.push(mesh);
    });
  }
  group.userData.motionUnits = units;
  const setOpacity = (a: number) => materials.forEach((m) => { m.opacity = a; });
  return { group, width: layout.width, height: layout.height, setOpacity };
}
