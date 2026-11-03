import * as THREE from 'three';
import type { IconObject, ImageObject, LineCap, LineObject, ShapeObject, SlideObject, TextObject } from '../../core/model/types';
import { glowPadding, gradientLine } from '../../core/objects/effects';
import { applyImageFilter } from '../../core/objects/imageFilter';
import { findShape, shapePath, shapeTextBox } from '../../core/objects/shapes';
import { cropSource } from '../../core/objects/image';
import { resolveTextStyle, type TextVAlign } from '../../core/objects/text';
import { ICON_BOX, ICON_STROKE, findIcon } from '../../core/icons/catalog';
import { loadImage } from '../assets';
import type { LookStyle } from '../look';
import { makeSheet, paddingFor, roundRectPath, sheetMesh, useShadow, useStroke, withAlpha } from './paint';
import { buildRichText, layoutRich, loadRichFonts, resolveTextEffect } from './text';
import { buildVideo } from './video';
import { buildModel } from './model';
import { POSTER_CONTEXT, type ObjectContext } from './media';
import { buildTable } from './table';
import { buildChart } from './chart';
import { buildDiagram } from './diagram';
import type { CellPos, TableGrid } from '../../core/objects/table';

/**
 * 每种自由元素怎么画。build 返回元素的内容（原点在元素中心、没有旋转）和实际大小；
 * 位置、旋转、显示隐藏、入场动画由 ObjectLayer 设在外面的槽位上。
 * 需要等待的东西（字体、图片）都在 build 里等完，返回时内容已经画好，所以导出的每一帧都是完整的。
 */

export interface BuiltObject {
  object: THREE.Object3D;
  /** 元素框的大小：选择框、点选、对齐都用它（不含投影、描边探出去的部分） */
  w: number;
  h: number;
  /** 文本框里文字本身的高度：框可以拉得比它高，不能比它矮 */
  fitH?: number;
  /** 表格的网格（舞台单位，从左上角量起，y 向下） */
  grid?: TableGrid;
  /**
   * 元素自己随时间变化的部分（图表的数据长出来）：每帧画之前用动画时间调一次。
   * 和入场动画一样只取决于时间。
   */
  animate?(t: number): void;
  /** 视频：开始播放以后过了多少秒（null = 还没开始），每帧调用一次 */
  media?(local: number | null): void;
  /** 导出时等视频跳到这一帧（media 之后、画之前） */
  settle?(): Promise<void>;
  /** 释放 three 物体以外的东西（视频元素、离屏贴图）。换掉或删除这个元素时调用 */
  release?(): void;
}

export interface BuildOptions {
  /** 正在画面上编辑的表格单元格：这一格的字先不画 */
  hiddenCell?: CellPos | null;
  /** 视频、3D 模型的运行环境；缺省只画封面、不画模型 */
  context?: ObjectContext;
}

/** 一段高 inner 的文字放进高 outer 的区域时，文字中心离区域中心的竖直距离（向上为正） */
const valignOffset = (valign: TextVAlign, outer: number, inner: number) =>
  valign === 'top' ? (outer - inner) / 2 : valign === 'bottom' ? -(outer - inner) / 2 : 0;

const opacityOf = (o: SlideObject) => o.opacity ?? 1;

async function text(o: TextObject, style: LookStyle): Promise<BuiltObject> {
  const s = resolveTextStyle(o.style, 'box');
  await loadRichFonts(o.text, s, style);
  const effect = resolveTextEffect(o.effect, (c) => style.color(c));
  const block = buildRichText(layoutRich(o.text, s, o.w, style), opacityOf(o), effect);
  const h = Math.max(block.height, o.h ?? 0);
  block.group.position.y = valignOffset(s.valign, h, block.height);
  const group = new THREE.Group();
  group.add(block.group);
  return { object: group, w: o.w, h, fitH: block.height };
}

async function shape(o: ShapeObject, style: LookStyle): Promise<BuiltObject> {
  const sheet = makeSheet(o.w, o.h, Math.max(paddingFor(o.stroke, o.shadow), glowPadding(o.glow) + 0.02));
  const { g, px } = sheet;
  const info = findShape(o.shape);
  const W = o.w * px, H = o.h * px;
  const path = new Path2D(shapePath(o.shape, W, H, o.radius === undefined ? undefined : o.radius * px));
  const rule = info?.fillRule ?? 'nonzero';
  const fill = o.fill ?? 'accent';
  const hasFill = fill !== 'none';
  if (o.glow) drawGlow(g, path, rule, o.glow, style, px, hasFill || !o.stroke);
  const shadowOff = useShadow(g, o.shadow, style, px);
  if (hasFill) {
    g.fillStyle = fillPaint(g, o, fill, style, W, H);
    if (o.glass) g.globalAlpha = glassBodyAlpha(o.glass);
    g.fill(path, rule);
    g.globalAlpha = 1;
    shadowOff(); // 有填充时投影只跟着填充走，描边不再重复投影
  }
  if (o.innerShadow) drawInnerShadow(g, path, rule, o.innerShadow, style, px, W, H);
  if (o.glass) drawGlass(g, path, rule, o.glass, W, H, px);
  if (o.stroke) {
    useStroke(g, o.stroke, style, px);
    g.stroke(path);
  }
  shadowOff();
  const group = new THREE.Group();
  group.add(sheetMesh(sheet, opacityOf(o)));
  if (o.text) {
    const s = resolveTextStyle(o.textStyle, 'shape');
    await loadRichFonts(o.text, s, style);
    const box = shapeTextBox(o.shape);
    const block = buildRichText(layoutRich(o.text, s, o.w * box.w, style), opacityOf(o));
    const offset = valignOffset(s.valign, box.h * o.h, block.height);
    block.group.position.set((box.x + box.w / 2 - 0.5) * o.w, (0.5 - (box.y + box.h / 2)) * o.h + offset, 0.001);
    group.add(block.group);
  }
  return { object: group, w: o.w, h: o.h };
}

/** 填充：纯色，或者从填充色到 gradient.to 的渐变（按角度铺满整个框） */
function fillPaint(g: CanvasRenderingContext2D, o: ShapeObject, fill: string, style: LookStyle, W: number, H: number): string | CanvasGradient {
  if (!o.gradient) return style.color(fill);
  const l = gradientLine(o.gradient.angle, W, H);
  const grad = g.createLinearGradient(l.x0, l.y0, l.x1, l.y1);
  grad.addColorStop(0, style.color(fill));
  grad.addColorStop(1, style.color(o.gradient.to));
  return grad;
}

/** 玻璃：填充越通透越淡（0.6 的通透度大约是 26% 的填充） */
const glassBodyAlpha = (glass: number) => 0.5 - glass * 0.4;

/**
 * 玻璃质感：上半部一层白色的反光（从上往下渐隐），左上角一块柔和的高光，再加一圈上亮下暗的细亮边。
 * 背后的画面不做模糊（三维场景里实时模糊开销太大），靠半透明和反光读出"玻璃"。
 */
function drawGlass(g: CanvasRenderingContext2D, path: Path2D, rule: CanvasFillRule, glass: number, W: number, H: number, px: number) {
  g.save();
  g.clip(path, rule);
  const sheen = g.createLinearGradient(0, 0, 0, H);
  sheen.addColorStop(0, `rgba(255,255,255,${0.32 - glass * 0.12})`);
  sheen.addColorStop(0.45, 'rgba(255,255,255,0.06)');
  sheen.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = sheen;
  g.fillRect(0, 0, W, H);
  const r = Math.max(W, H) * 0.6;
  const spot = g.createRadialGradient(W * 0.18, H * 0.08, 0, W * 0.18, H * 0.08, r);
  spot.addColorStop(0, 'rgba(255,255,255,0.22)');
  spot.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = spot;
  g.fillRect(0, 0, W, H);
  g.restore();
  const edge = g.createLinearGradient(0, 0, 0, H);
  edge.addColorStop(0, 'rgba(255,255,255,0.75)');
  edge.addColorStop(0.5, 'rgba(255,255,255,0.25)');
  edge.addColorStop(1, 'rgba(255,255,255,0.12)');
  g.strokeStyle = edge;
  g.lineWidth = Math.max(1, 0.014 * px);
  g.stroke(path);
}

/** 发光边：形状（或空心形状的轮廓）带着彩色的大投影画几遍，叠出一圈光；本体之后再画在上面 */
function drawGlow(g: CanvasRenderingContext2D, path: Path2D, rule: CanvasFillRule, glow: NonNullable<ShapeObject['glow']>, style: LookStyle, px: number, solid: boolean) {
  const color = style.color(glow.color);
  g.save();
  g.shadowColor = withAlpha(color, Math.min(1, 0.4 + glow.strength * 0.6));
  g.shadowBlur = glow.size * px;
  g.fillStyle = g.strokeStyle = color;
  g.lineWidth = Math.max(1, 0.02 * px);
  const passes = glow.strength > 0.66 ? 3 : glow.strength > 0.33 ? 2 : 1;
  for (let i = 0; i < passes; i++) {
    if (solid) g.fill(path, rule);
    else g.stroke(path);
  }
  g.restore();
}

/** 内阴影：只在形状里面画；形状外面一圈大框的投影落进形状边缘 */
function drawInnerShadow(g: CanvasRenderingContext2D, path: Path2D, rule: CanvasFillRule, s: NonNullable<ShapeObject['innerShadow']>, style: LookStyle, px: number, W: number, H: number) {
  const blur = s.blur * px;
  const ring = new Path2D();
  ring.rect(-W - blur * 4, -H - blur * 4, W * 3 + blur * 8, H * 3 + blur * 8);
  ring.addPath(path);
  g.save();
  g.clip(path, rule);
  g.shadowColor = withAlpha(style.color(s.color), s.opacity);
  g.shadowBlur = blur;
  g.fillStyle = '#000';
  g.fill(ring, 'evenodd');
  g.restore();
}

/**
 * 柔化边缘：图片按外形从边缘往里 f 像素逐渐变透明。
 * 先画一张外形的遮罩、把边缘那一圈擦掉，再用投影把遮罩模糊（各浏览器都支持投影模糊，不依赖 canvas filter），
 * 最后只留下图片和遮罩重叠的部分。
 */
function featherEdges(canvas: HTMLCanvasElement, outline: Path2D, rect: { x: number; y: number }, f: number) {
  const W = canvas.width, H = canvas.height;
  const hard = document.createElement('canvas');
  hard.width = W;
  hard.height = H;
  const m = hard.getContext('2d')!;
  m.translate(rect.x, rect.y);
  m.fillStyle = '#000';
  m.fill(outline);
  m.globalCompositeOperation = 'destination-out';
  m.lineWidth = f;
  m.stroke(outline);
  const soft = document.createElement('canvas');
  soft.width = W;
  soft.height = H;
  const b = soft.getContext('2d')!;
  // 把遮罩画到画布外面，只让它的投影落进来：投影就是模糊过的遮罩
  const shift = W + f * 4 + 16;
  b.shadowColor = '#000';
  b.shadowBlur = f;
  b.shadowOffsetX = shift;
  b.drawImage(hard, -shift, 0);
  const g = canvas.getContext('2d')!;
  g.save();
  g.globalCompositeOperation = 'destination-in';
  g.drawImage(soft, 0, 0);
  g.restore();
}

/** 线条端点的大小（舞台单位）：箭头随线宽变大，但细线上也要看得清 */
const capLength = (width: number) => width * 3.5 + 0.08;
const capWidth = (width: number) => width * 3 + 0.08;

function line(o: LineObject, style: LookStyle): BuiltObject {
  const t = o.stroke.width;
  const hasCap = (c?: LineCap) => !!c && c !== 'none';
  const thick = Math.max(t, hasCap(o.start) || hasCap(o.end) ? capWidth(t) : 0);
  const sheet = makeSheet(o.w, thick, 0.02);
  const { g, px } = sheet;
  const mid = (thick / 2) * px, len = o.w * px;
  const inset = (c?: LineCap) => (c === 'arrow' ? capLength(t) * px * 0.7 : 0);
  useStroke(g, o.stroke, style, px);
  g.beginPath();
  g.moveTo(inset(o.start), mid);
  g.lineTo(len - inset(o.end), mid);
  g.stroke();
  g.setLineDash([]);
  g.fillStyle = style.color(o.stroke.color);
  const drawCap = (c: LineCap | undefined, x: number, dir: 1 | -1) => {
    if (c === 'arrow') {
      const l = capLength(t) * px, w = capWidth(t) * px;
      g.beginPath();
      g.moveTo(x, mid);
      g.lineTo(x - dir * l, mid - w / 2);
      g.lineTo(x - dir * l, mid + w / 2);
      g.closePath();
      g.fill();
    } else if (c === 'dot') {
      g.beginPath();
      g.arc(x - dir * (capWidth(t) * px) / 2, mid, (capWidth(t) * px) / 2, 0, Math.PI * 2);
      g.fill();
    }
  };
  drawCap(o.start, 0, -1);
  drawCap(o.end, len, 1);
  const group = new THREE.Group();
  group.add(sheetMesh(sheet, opacityOf(o)));
  return { object: group, w: o.w, h: thick };
}

async function image(o: ImageObject, style: LookStyle): Promise<BuiltObject> {
  const img = await loadImage(o.src);
  const sheet = makeSheet(o.w, o.h, paddingFor(o.stroke, o.shadow));
  const { g, px } = sheet;
  const W = o.w * px, H = o.h * px;
  // 图片落在框里的位置（像素，左上角起）：cover 按裁剪设置铺满框，contain 完整放下、居中
  let rect = { x: 0, y: 0, w: W, h: H };
  if (img && o.fit === 'contain') {
    const k = Math.min(W / img.naturalWidth, H / img.naturalHeight);
    rect = { x: (W - img.naturalWidth * k) / 2, y: (H - img.naturalHeight * k) / 2, w: img.naturalWidth * k, h: img.naturalHeight * k };
  }
  // 外形：蒙版形状，或者（可以带圆角的）矩形。contain 时外形贴着图片本身
  const outline = o.mask
    ? new Path2D(shapePath(o.mask, rect.w, rect.h))
    : roundRectPath(rect.w, rect.h, Math.min((o.radius ?? 0) * px, rect.w / 2, rect.h / 2));
  // 先在另一张画布上按外形把图片裁出来，再整张带投影画上来，投影才会贴着图片的形状
  const clip = document.createElement('canvas');
  clip.width = Math.max(1, Math.ceil(W));
  clip.height = Math.max(1, Math.ceil(H));
  const c = clip.getContext('2d')!;
  c.translate(rect.x, rect.y);
  c.clip(outline);
  c.setTransform(1, 0, 0, 1, 0, 0);
  if (img && o.fit === 'contain') {
    c.drawImage(img, rect.x, rect.y, rect.w, rect.h);
  } else if (img) {
    const nat = { w: img.naturalWidth, h: img.naturalHeight };
    const src = cropSource({ w: o.w, h: o.h }, nat, o.crop);
    c.drawImage(img, src.sx, src.sy, src.sw, src.sh, 0, 0, W, H);
  } else {
    c.fillStyle = style.tone === 'dark' ? '#2a2d36' : '#e6e8ee';
    c.fillRect(0, 0, W, H);
  }
  c.setTransform(1, 0, 0, 1, 0, 0);
  if (img && o.filter) {
    const data = c.getImageData(0, 0, clip.width, clip.height);
    applyImageFilter(data.data, o.filter);
    c.putImageData(data, 0, 0);
  }
  if (o.feather) featherEdges(clip, outline, rect, o.feather * px);
  const shadowOff = useShadow(g, o.shadow, style, px);
  g.drawImage(clip, 0, 0);
  shadowOff();
  if (o.stroke) {
    useStroke(g, o.stroke, style, px);
    g.translate(rect.x, rect.y);
    g.stroke(outline);
    g.translate(-rect.x, -rect.y);
  }
  const group = new THREE.Group();
  group.add(sheetMesh(sheet, opacityOf(o)));
  return { object: group, w: o.w, h: o.h };
}

function icon(o: IconObject, style: LookStyle): BuiltObject {
  const info = findIcon(o.icon);
  const sheet = makeSheet(o.w, o.h, 0.02);
  const { g, px } = sheet;
  // 图标按正方形画，放在框的中间（框被拉长时图标不变形）
  const side = Math.min(o.w, o.h) * px;
  const k = side / ICON_BOX;
  g.translate((o.w * px - side) / 2, (o.h * px - side) / 2);
  g.scale(k, k);
  g.strokeStyle = style.color(o.color ?? 'accent');
  g.lineWidth = ICON_STROKE * (o.weight ?? 1);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  for (const d of info?.paths ?? []) g.stroke(new Path2D(d));
  const group = new THREE.Group();
  group.add(sheetMesh(sheet, opacityOf(o)));
  return { object: group, w: o.w, h: o.h };
}

export function buildObject(o: SlideObject, style: LookStyle, options: BuildOptions = {}): Promise<BuiltObject> {
  const context = options.context ?? POSTER_CONTEXT;
  switch (o.kind) {
    case 'table': return buildTable(o, style, options);
    case 'chart': return buildChart(o, style);
    case 'diagram': return buildDiagram(o, style);
    case 'text': return text(o, style);
    case 'shape': return shape(o, style);
    case 'line': return Promise.resolve(line(o, style));
    case 'image': return image(o, style);
    case 'icon': return Promise.resolve(icon(o, style));
    case 'video': return buildVideo(o, style, context);
    case 'model': return buildModel(o, style, context);
  }
}
