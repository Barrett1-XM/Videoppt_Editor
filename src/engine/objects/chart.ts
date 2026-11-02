import * as THREE from 'three';
import type { ChartObject } from '../../core/model/types';
import {
  CHART_GROW_SECONDS, CHART_TEXT_SIZE, OBJECT_ENTER_AT, barShapes, decimalsOf, formatChartValue, isCartesian, lineSeries, niceScale, pieSlices,
  readableOn, resolveChartOptions, seriesColors, sliceColors, smoothControls, tint, valueExtent, valuePosition, categoryCenter,
  type BarShape, type PlotRect, type ValueScale,
} from '../../core/objects';
import { resolveMotion } from '../../core/motion/motion';
import { fontStack } from '../../core/fonts/catalog';
import { ensureFonts } from '../fonts';
import { roundRect } from '../kit/canvas';
import type { LookStyle } from '../look';
import { makeSheet, sheetMesh, type Sheet } from './paint';
import type { BuiltObject } from './build';

/**
 * 图表画成一张贴图：标题、图例、坐标轴和网格、数据（柱子、折线、面积、扇形）、数据标签。
 * 图形的位置由 core/objects/chart.ts 算，这里只管量字、排版和画。
 *
 * 入场时数据"长出来"（柱子升起、折线从左画到右、饼图转出来）：animate(t) 按时间算出进度，
 * 进度变了就重画这张贴图。进度只取决于时间，所以预览、放映、导出的每一帧都一样。
 */

const easeOut = (x: number) => 1 - (1 - x) ** 3;
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
/** 数据标签在进度到这里以后才淡入（数字跟着柱子长到位再出现） */
const LABELS_FROM = 0.75;

interface Fonts {
  body: string;
  bodyWeight: number;
  heading: string;
  headingWeight: number;
}

/** 画图要用的东西：画布、像素比例、字号、颜色 */
interface Ctx {
  g: CanvasRenderingContext2D;
  /** 文字的像素字号 */
  S: number;
  fonts: Fonts;
  colors: { text: string; muted: string; heading: string; grid: string; zero: string; bg: string };
  series: string[];
  decimals: number;
  unit: string;
}

const font = (c: Ctx, scale = 1, bold = false, heading = false) =>
  `${bold ? 700 : heading ? c.fonts.headingWeight : c.fonts.bodyWeight} ${c.S * scale}px ${heading ? c.fonts.heading : c.fonts.body}`;

/** 文字太长放不下时截断加省略号（留半个像素的余量：量出来的宽度有浮点误差） */
function fit(g: CanvasRenderingContext2D, text: string, maxW: number): string {
  const limit = maxW + 0.5;
  if (g.measureText(text).width <= limit) return text;
  const chars = Array.from(text);
  while (chars.length > 1 && g.measureText(chars.join('') + '…').width > limit) chars.pop();
  return chars.join('') + '…';
}

export async function buildChart(o: ChartObject, style: LookStyle): Promise<BuiltObject> {
  const text = [o.options?.title ?? '', ...o.data.categories, ...o.data.series.map((s) => s.name), '0123456789.,-%', o.options?.unit ?? ''].join('');
  await ensureFonts([{ def: style.bodyFont, weight: style.bodyWeight }, { def: style.bodyFont, weight: 700 }, { def: style.headingFont, weight: style.headingWeight }], text);

  const sheet = makeSheet(o.w, o.h, 0.02);
  const mesh = sheetMesh(sheet, o.opacity ?? 1);
  const texture = (mesh.material as THREE.MeshBasicMaterial).map!;
  const draw = (p: number) => {
    const { g } = sheet;
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, sheet.canvas.width, sheet.canvas.height);
    g.restore();
    drawChart(sheet, o, style, p);
    texture.needsUpdate = true;
  };
  draw(1);

  const opts = resolveChartOptions(o);
  const start = o.motion ? resolveMotion(o.motion, OBJECT_ENTER_AT).delay : OBJECT_ENTER_AT;
  let shown = 1;
  const animate = opts.grow
    ? (t: number) => {
      const p = easeOut(clamp01((t - start) / CHART_GROW_SECONDS));
      if (Math.abs(p - shown) < 1e-4) return;
      shown = p;
      draw(p);
    }
    : undefined;

  const group = new THREE.Group();
  group.add(mesh);
  return { object: group, w: o.w, h: o.h, animate };
}

/** 画整张图：p 是数据长出来的进度 */
function drawChart(sheet: Sheet, o: ChartObject, style: LookStyle, p: number) {
  const { g, px } = sheet;
  const W = o.w * px, H = o.h * px;
  const opts = resolveChartOptions(o);
  const ink = style.color('body');
  const bg = style.color('background');
  const c: Ctx = {
    g,
    S: (o.textSize ?? CHART_TEXT_SIZE) * px,
    fonts: { body: fontStack(style.bodyFont), bodyWeight: style.bodyWeight, heading: fontStack(style.headingFont), headingWeight: style.headingWeight },
    colors: {
      text: ink, muted: style.color('muted'), heading: style.color('heading'),
      grid: tint(ink, 0.14, bg), zero: tint(ink, 0.4, bg), bg,
    },
    series: isCartesian(o.chart) ? seriesColors(o, (v) => style.color(v)) : sliceColors(o, (v) => style.color(v)),
    decimals: decimalsOf(o.data),
    unit: opts.unit ?? '',
  };
  const pad = c.S * 0.4;
  let top = pad;
  g.textBaseline = 'alphabetic';

  if (opts.title) {
    g.font = font(c, 1.3, false, true);
    g.fillStyle = c.colors.heading;
    g.textAlign = 'left';
    g.fillText(fit(g, opts.title, W - pad * 2), pad, top + c.S * 1.3 * 0.85);
    top += c.S * 1.3 * 1.55;
  }

  if (!isCartesian(o.chart)) return drawPie(c, o, { x: pad, y: top, w: W - pad * 2, h: H - top - pad }, opts.legend, opts.labels, p);

  if (opts.legend && o.data.series.length > 0) top += drawLegend(c, o.data.series.map((s) => s.name), pad, top, W - pad * 2) + c.S * 0.5;
  drawCartesian(c, o, { x: pad, y: top, w: W - pad * 2, h: H - top - pad }, opts, p);
}

/** 横排的图例（放不下时换行），返回占的高度 */
function drawLegend(c: Ctx, names: readonly string[], x0: number, y0: number, maxW: number): number {
  const { g, S } = c;
  g.font = font(c, 0.9);
  g.textAlign = 'left';
  const sw = S * 0.7, gap = S * 0.35, sep = S * 1.1, lineH = S * 1.35;
  let x = x0, y = y0;
  names.forEach((name, i) => {
    const label = fit(g, name || `系列 ${i + 1}`, maxW - sw - gap);
    const w = sw + gap + g.measureText(label).width;
    if (x > x0 && x + w > x0 + maxW) { x = x0; y += lineH; }
    g.fillStyle = c.series[i];
    roundRect(g, x, y + (lineH - sw) / 2, sw, sw, sw * 0.25);
    g.fill();
    g.fillStyle = c.colors.text;
    g.fillText(label, x + sw + gap, y + lineH / 2 + S * 0.32);
    x += w + sep;
  });
  return y + lineH - y0;
}

type Opts = ReturnType<typeof resolveChartOptions>;

/** 柱状、条形、折线、面积：坐标轴、网格、数据 */
function drawCartesian(c: Ctx, o: ChartObject, area: PlotRect, opts: Opts, p: number) {
  const { g, S } = c;
  const horizontal = o.chart === 'bar';
  const scale = niceScale(...valueExtent(o));
  const tickText = (v: number) => formatChartValue(v, c.decimals, c.unit);
  g.font = font(c, 0.85);
  const tickW = Math.max(...scale.ticks.map((t) => g.measureText(tickText(t)).width));
  const catW = Math.max(0, ...o.data.categories.map((t) => g.measureText(t).width));

  // 绘图区：左边留给数值刻度（条形图是分类名），下边留给分类名（条形图是数值刻度），上面给数据标签留一点
  const left = horizontal ? Math.min(catW, area.w * 0.32) + S * 0.6 : tickW + S * 0.6;
  const bottom = S * 1.5;
  const headroom = opts.labels ? S * 1.2 : S * 0.5;
  const plot: PlotRect = { x: area.x + left, y: area.y + headroom, w: Math.max(1, area.w - left - (horizontal && opts.labels ? S * 2.5 : S * 0.3)), h: Math.max(1, area.h - bottom - headroom) };

  drawAxes(c, o, plot, scale, opts.grid, tickText);
  if (o.chart === 'column' || o.chart === 'bar') drawBars(c, o, plot, scale, opts.labels, p);
  else drawLines(c, o, plot, scale, opts, p);
}

/** 网格线、零线、刻度和分类名 */
function drawAxes(c: Ctx, o: ChartObject, plot: PlotRect, scale: ValueScale, grid: boolean, tickText: (v: number) => string) {
  const { g, S } = c;
  const horizontal = o.chart === 'bar';
  const hair = Math.max(1, S * 0.06);
  g.font = font(c, 0.85);
  g.fillStyle = c.colors.muted;
  for (const t of scale.ticks) {
    const at = valuePosition(o, plot, scale, t);
    if (grid || t === 0) {
      g.fillStyle = t === 0 ? c.colors.zero : c.colors.grid;
      if (horizontal) g.fillRect(at - hair / 2, plot.y, hair, plot.h);
      else g.fillRect(plot.x, at - hair / 2, plot.w, hair);
    }
    g.fillStyle = c.colors.muted;
    if (horizontal) {
      g.textAlign = 'center';
      g.fillText(tickText(t), at, plot.y + plot.h + S * 1.15);
    } else {
      g.textAlign = 'right';
      g.fillText(tickText(t), plot.x - S * 0.45, at + S * 0.3);
    }
  }
  // 分类名：放不下时截断
  const n = Math.max(1, o.data.categories.length);
  const band = (horizontal ? plot.h : plot.w) / n;
  g.fillStyle = c.colors.text;
  o.data.categories.forEach((name, i) => {
    const at = categoryCenter(o, plot, i);
    if (horizontal) {
      g.textAlign = 'right';
      g.fillText(fit(g, name, plot.x - S * 0.9), plot.x - S * 0.45, at + S * 0.3);
    } else {
      g.textAlign = 'center';
      g.fillText(fit(g, name, band * 0.96), at, plot.y + plot.h + S * 1.15);
    }
  });
}

/** 柱子：朝外的一端做成小圆角；数据标签放在柱子外端 */
function drawBars(c: Ctx, o: ChartObject, plot: PlotRect, scale: ValueScale, labels: boolean, p: number) {
  const { g, S } = c;
  const bars = barShapes(o, plot, scale, p);
  const stacked = resolveChartOptions(o).stacked;
  for (const b of bars) {
    if (b.w < 0.5 && b.h < 0.5) continue;
    g.fillStyle = c.series[b.series];
    barPath(g, b, Math.min(S * 0.25, (b.dir === 'up' || b.dir === 'down' ? b.w : b.h) * 0.2));
    g.fill();
  }
  if (!labels || p < LABELS_FROM) return;
  g.globalAlpha = (p - LABELS_FROM) / (1 - LABELS_FROM);
  g.font = font(c, 0.8);
  for (const b of bars) {
    const text = formatChartValue(b.value, c.decimals, c.unit);
    if (stacked) {
      // 堆叠时标签写在每一段的中间，颜色和这一段的底色对比
      if (Math.min(b.w, b.h) < S * 0.9) continue;
      g.fillStyle = readableOn(c.series[b.series]);
      g.textAlign = 'center';
      g.fillText(text, b.x + b.w / 2, b.y + b.h / 2 + S * 0.28);
      continue;
    }
    g.fillStyle = c.colors.text;
    if (b.dir === 'up') { g.textAlign = 'center'; g.fillText(text, b.x + b.w / 2, b.y - S * 0.35); }
    else if (b.dir === 'down') { g.textAlign = 'center'; g.fillText(text, b.x + b.w / 2, b.y + b.h + S * 1.0); }
    else if (b.dir === 'right') { g.textAlign = 'left'; g.fillText(text, b.x + b.w + S * 0.3, b.y + b.h / 2 + S * 0.28); }
    else { g.textAlign = 'right'; g.fillText(text, b.x - S * 0.3, b.y + b.h / 2 + S * 0.28); }
  }
  g.globalAlpha = 1;
}

/** 柱子的路径：只有朝外的两个角是圆角 */
function barPath(g: CanvasRenderingContext2D, b: BarShape, r: number) {
  const { x, y, w, h } = b;
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  const tl = b.dir === 'up' || b.dir === 'left' ? rr : 0;
  const tr = b.dir === 'up' || b.dir === 'right' ? rr : 0;
  const br = b.dir === 'down' || b.dir === 'right' ? rr : 0;
  const bl = b.dir === 'down' || b.dir === 'left' ? rr : 0;
  g.beginPath();
  g.moveTo(x + tl, y);
  g.lineTo(x + w - tr, y);
  g.arcTo(x + w, y, x + w, y + tr, tr);
  g.lineTo(x + w, y + h - br);
  g.arcTo(x + w, y + h, x + w - br, y + h, br);
  g.lineTo(x + bl, y + h);
  g.arcTo(x, y + h, x, y + h - bl, bl);
  g.lineTo(x, y + tl);
  g.arcTo(x, y, x + tl, y, tl);
  g.closePath();
}

/** 折线、面积：从左往右画出来（p 是画到哪了）；点不多时画上圆点 */
function drawLines(c: Ctx, o: ChartObject, plot: PlotRect, scale: ValueScale, opts: Opts, p: number) {
  const { g, S } = c;
  const all = lineSeries(o, plot, scale);
  const area = o.chart === 'area';
  const dots = o.data.categories.length <= 12;
  g.save();
  g.beginPath();
  g.rect(plot.x - S, 0, (plot.w + S * 2) * p, plot.y + plot.h + S);
  g.clip();
  // 面积先画（叠在后面），线和点后画
  if (area) {
    [...all].reverse().forEach((s, ri) => {
      const i = all.length - 1 - ri;
      for (const run of runs(s.points)) {
        const grad = g.createLinearGradient(0, plot.y, 0, plot.y + plot.h);
        grad.addColorStop(0, tint(c.series[i], opts.stacked ? 0.75 : 0.45, c.colors.bg));
        grad.addColorStop(1, tint(c.series[i], opts.stacked ? 0.55 : 0.04, c.colors.bg));
        g.fillStyle = grad;
        g.beginPath();
        trace(g, run, opts.smooth);
        for (let k = run.length - 1; k >= 0; k--) g.lineTo(run[k].x, s.base[run[k].category]);
        g.closePath();
        g.fill();
      }
    });
  }
  all.forEach((s, i) => {
    g.strokeStyle = c.series[i];
    g.lineWidth = S * 0.16;
    g.lineJoin = 'round';
    g.lineCap = 'round';
    for (const run of runs(s.points)) {
      g.beginPath();
      trace(g, run, opts.smooth);
      g.stroke();
      if (!dots) continue;
      for (const pt of run) {
        g.beginPath();
        g.arc(pt.x, pt.y, S * 0.26, 0, Math.PI * 2);
        g.fillStyle = c.colors.bg;
        g.fill();
        g.beginPath();
        g.arc(pt.x, pt.y, S * 0.17, 0, Math.PI * 2);
        g.fillStyle = c.series[i];
        g.fill();
      }
    }
  });
  g.restore();

  if (!opts.labels || p < LABELS_FROM) return;
  g.globalAlpha = (p - LABELS_FROM) / (1 - LABELS_FROM);
  g.font = font(c, 0.8);
  g.textAlign = 'center';
  g.fillStyle = c.colors.text;
  for (const s of all) for (const pt of s.points) if (pt) g.fillText(formatChartValue(pt.value, c.decimals, c.unit), pt.x, pt.y - S * 0.55);
  g.globalAlpha = 1;
}

type Pt = { x: number; y: number; category: number };

/** 连续有数据的几段（空值处断开） */
function runs(points: readonly (Pt | null)[]): Pt[][] {
  const out: Pt[][] = [];
  let cur: Pt[] = [];
  for (const p of points) {
    if (p) cur.push(p);
    else if (cur.length) { out.push(cur); cur = []; }
  }
  if (cur.length) out.push(cur);
  return out;
}

/** 沿一段点画路径（折线或平滑曲线） */
function trace(g: CanvasRenderingContext2D, run: readonly Pt[], smooth: boolean) {
  g.moveTo(run[0].x, run[0].y);
  if (!smooth || run.length < 3) {
    for (let i = 1; i < run.length; i++) g.lineTo(run[i].x, run[i].y);
    return;
  }
  smoothControls(run).forEach((ctl, i) => g.bezierCurveTo(ctl.c1[0], ctl.c1[1], ctl.c2[0], ctl.c2[1], run[i + 1].x, run[i + 1].y));
}

/** 饼图、环形图：扇形从正上方顺时针转出来；图例在右边；比例（或数值）写在扇形上 */
function drawPie(c: Ctx, o: ChartObject, area: PlotRect, legend: boolean, labels: boolean, p: number) {
  const { g, S } = c;
  const legendW = legend ? Math.min(area.w * 0.42, S * 0.7 + S * 0.4 + Math.max(0, ...o.data.categories.map((t) => { g.font = font(c, 0.9); return g.measureText(t).width; }))) : 0;
  const pieW = area.w - (legend ? legendW + S : 0);
  const R = Math.max(1, Math.min(pieW, area.h) / 2);
  const cx = area.x + pieW / 2, cy = area.y + area.h / 2;
  const inner = o.chart === 'donut' ? R * 0.58 : 0;
  const slices = pieSlices(o, p);

  for (const s of slices) {
    g.beginPath();
    g.arc(cx, cy, R, s.start, s.end);
    if (inner) g.arc(cx, cy, inner, s.end, s.start, true);
    else g.lineTo(cx, cy);
    g.closePath();
    g.fillStyle = c.series[s.category];
    g.fill();
  }
  // 块与块之间用背景色细线隔开
  if (slices.length > 1) {
    g.strokeStyle = c.colors.bg;
    g.lineWidth = Math.max(1, S * 0.12);
    for (const s of slices) {
      g.beginPath();
      g.moveTo(cx + Math.cos(s.start) * inner, cy + Math.sin(s.start) * inner);
      g.lineTo(cx + Math.cos(s.start) * R, cy + Math.sin(s.start) * R);
      g.stroke();
    }
  }

  if (labels && p >= LABELS_FROM) {
    g.globalAlpha = (p - LABELS_FROM) / (1 - LABELS_FROM);
    g.font = font(c, 0.85, true);
    g.textAlign = 'center';
    const mid = inner ? (R + inner) / 2 : R * 0.64;
    for (const s of slices) {
      if (s.fraction < 0.05) continue; // 太小的块写不下
      const a = (s.start + s.end) / 2;
      const text = c.unit ? formatChartValue(s.value, c.decimals, c.unit) : `${Math.round(s.fraction * 1000) / 10}%`;
      g.fillStyle = readableOn(c.series[s.category]);
      g.fillText(text, cx + Math.cos(a) * mid, cy + Math.sin(a) * mid + S * 0.3);
    }
    g.globalAlpha = 1;
  }

  if (legend) {
    g.font = font(c, 0.9);
    g.textAlign = 'left';
    const sw = S * 0.7, lineH = S * 1.45;
    const x = area.x + area.w - legendW;
    const y0 = cy - (o.data.categories.length * lineH) / 2;
    o.data.categories.forEach((name, i) => {
      const y = y0 + i * lineH;
      g.fillStyle = c.series[i];
      roundRect(g, x, y + (lineH - sw) / 2, sw, sw, sw * 0.25);
      g.fill();
      g.fillStyle = c.colors.text;
      g.fillText(fit(g, name, legendW - sw - S * 0.4), x + sw + S * 0.4, y + lineH / 2 + S * 0.32);
    });
  }
}
