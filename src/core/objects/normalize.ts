import type {
  ChartObject, ConnectorSide, DiagramObject, IconObject, ImageObject, LineAttachment, LineCap, LineObject, ModelObject, ObjectBase, ObjectKind,
  ShadowStyle, ShapeObject, SlideObject, StrokeStyle, TableCell, TableObject, TextObject, VideoObject,
} from '../model/types';
import { createId } from '../model/ids';
import { normalizeMotion } from '../motion/motion';
import { normalizeColor } from './colors';
import { findShape } from './shapes';
import { findIcon } from '../icons/catalog';
import { isFontChoice, normalizeTextStyle } from './text';
import { isBlank, normalizeRich } from '../richtext/rich';
import {
  TABLE_COL_MIN, TABLE_MAX_COLS, TABLE_MAX_ROWS, TABLE_ROW_HEIGHT, TABLE_ROW_MAX, TABLE_ROW_MIN, normalizeFractions, normalizeTableDesign,
} from './table';
import { isImageMask, normalizeCrop } from './image';
import { CHART_TEXT_MAX, CHART_TEXT_MIN, CHART_TEXT_SIZE, isChartType, normalizeChartData, normalizeChartOptions } from './chart';
import { normalizeGlass, normalizeGlow, normalizeGradientFill, normalizeInnerShadow, normalizeTextEffect } from './effects';
import { FEATHER_MAX, normalizeImageFilter } from './imageFilter';
import { MODEL_PITCH_LIMIT, MODEL_SPIN_MAX, VIDEO_LENGTH_MAX, videoRange } from './media';
import { isAssetRef } from '../music/catalog';
import { DIAGRAM_TEXT_MAX, DIAGRAM_TEXT_MIN, DIAGRAM_TEXT_SIZE, isDiagramColors, isDiagramLayout, normalizeDiagramItems } from './diagram';

/**
 * 自由元素的数据规则：外部来的数据（文件、本地草稿、粘贴）和命令的结果都经过这里，
 * 保证"什么样的元素是合法的"只在一个地方定义。规则和 core/layout 一致：非法的丢掉，数值夹紧，
 * 等于缺省值的可选字段不存。
 */

/** 一页最多多少个自由元素（再多编辑会卡，也不是演示该有的样子） */
export const MAX_OBJECTS = 300;
/** 宽高的范围（舞台单位，画面宽约 11.2） */
export const SIZE_MIN = 0.05;
export const SIZE_MAX = 40;
/** 位置的范围：允许放到画面外一些（入场前藏在外面），但不能无限远 */
export const POSITION_LIMIT = 30;
export const STROKE_MIN = 0.005;
export const STROKE_MAX = 0.6;
export const SHADOW_BLUR_MAX = 2;
export const SHADOW_OFFSET_MAX = 2;
export const ICON_WEIGHT_MIN = 0.5;
export const ICON_WEIGHT_MAX = 3;
export const NAME_MAX = 40;

export const OBJECT_KINDS: readonly ObjectKind[] = ['text', 'shape', 'line', 'image', 'icon', 'table', 'chart', 'diagram', 'video', 'model'];

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
/** 保留 3 位小数：拖动产生的浮点噪声不进文件，精度对画面也足够 */
const round3 = (v: number) => Math.round(v * 1000) / 1000;
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const num = (v: unknown, lo: number, hi: number, fallback: number) => (finite(v) ? round3(clamp(v, lo, hi)) : fallback);

/** 角度规范到 (-180, 180]，保留 1 位小数 */
export function normalizeRotation(deg: number): number {
  let r = deg % 360;
  if (r > 180) r -= 360;
  if (r <= -180) r += 360;
  return Math.round(r * 10) / 10 || 0; // 不要 -0（存进文档、比较时都别扭）
}

export function normalizeStroke(raw: unknown): StrokeStyle | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const color = normalizeColor(r.color);
  if (!color || !finite(r.width) || r.width <= 0) return undefined;
  const out: StrokeStyle = { color, width: round3(clamp(r.width, STROKE_MIN, STROKE_MAX)) };
  if (r.dash === 'dash' || r.dash === 'dot') out.dash = r.dash;
  return out;
}

export function normalizeShadow(raw: unknown): ShadowStyle | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const color = normalizeColor(r.color);
  if (!color) return undefined;
  const opacity = num(r.opacity, 0, 1, 0.3);
  if (opacity === 0) return undefined;
  return {
    color, opacity,
    blur: num(r.blur, 0, SHADOW_BLUR_MAX, 0.2),
    dx: num(r.dx, -SHADOW_OFFSET_MAX, SHADOW_OFFSET_MAX, 0),
    dy: num(r.dy, -SHADOW_OFFSET_MAX, SHADOW_OFFSET_MAX, 0.08),
  };
}

const cap = (v: unknown): LineCap | undefined => (v === 'arrow' || v === 'dot' ? v : undefined);

/** 所有种类共有的字段 */
function base(r: Record<string, unknown>): ObjectBase {
  const out: ObjectBase = {
    id: typeof r.id === 'string' && r.id ? r.id : createId(),
    x: num(r.x, -POSITION_LIMIT, POSITION_LIMIT, 0),
    y: num(r.y, -POSITION_LIMIT, POSITION_LIMIT, 0),
    w: num(r.w, SIZE_MIN, SIZE_MAX, 2),
  };
  if (finite(r.rotation)) { const v = normalizeRotation(r.rotation); if (v !== 0) out.rotation = v; }
  if (finite(r.opacity)) { const v = Math.round(clamp(r.opacity, 0, 1) * 100) / 100; if (v !== 1) out.opacity = v; }
  if (r.locked === true) out.locked = true;
  if (r.hidden === true) out.hidden = true;
  if (typeof r.name === 'string' && r.name.trim()) out.name = r.name.trim().slice(0, NAME_MAX);
  if (typeof r.group === 'string' && r.group) out.group = r.group;
  const motion = normalizeMotion(r.motion);
  if (motion) out.motion = motion;
  return out;
}

const height = (r: Record<string, unknown>) => num(r.h, SIZE_MIN, SIZE_MAX, 2);

function text(r: Record<string, unknown>): TextObject | undefined {
  if (typeof r.text !== 'string' && !Array.isArray(r.text)) return undefined;
  const style = normalizeTextStyle(r.style, 'box');
  if (!style) return undefined;
  const out: TextObject = { ...base(r), kind: 'text', text: normalizeRich(r.text, isFontChoice), style };
  if (finite(r.h)) out.h = height(r);
  const effect = normalizeTextEffect(r.effect);
  if (effect) out.effect = effect;
  return out;
}

function shape(r: Record<string, unknown>): ShapeObject | undefined {
  if (!findShape(r.shape)) return undefined;
  const out: ShapeObject = { ...base(r), kind: 'shape', shape: r.shape as string, h: height(r) };
  if (r.fill === 'none') out.fill = 'none';
  else { const fill = normalizeColor(r.fill); if (fill && fill !== 'accent') out.fill = fill; }
  const stroke = normalizeStroke(r.stroke);
  if (stroke) out.stroke = stroke;
  if (finite(r.radius) && findShape(r.shape)?.rounded) out.radius = round3(clamp(r.radius, 0, Math.min(out.w, out.h) / 2));
  const shadow = normalizeShadow(r.shadow);
  if (shadow) out.shadow = shadow;
  const gradient = out.fill === 'none' ? undefined : normalizeGradientFill(r.gradient);
  if (gradient) out.gradient = gradient;
  const glass = normalizeGlass(r.glass);
  if (glass) out.glass = glass;
  const glow = normalizeGlow(r.glow);
  if (glow) out.glow = glow;
  const inner = normalizeInnerShadow(r.innerShadow);
  if (inner) out.innerShadow = inner;
  const rich = typeof r.text === 'string' || Array.isArray(r.text) ? normalizeRich(r.text, isFontChoice) : undefined;
  // 形状里没有字（或者只剩空白）时不存文字和文字样式
  if (rich && !isBlank(rich)) {
    out.text = rich;
    const ts = normalizeTextStyle(r.textStyle, 'shape');
    if (ts) out.textStyle = ts;
  }
  return out;
}

function line(r: Record<string, unknown>): LineObject | undefined {
  const stroke = normalizeStroke(r.stroke);
  if (!stroke) return undefined;
  const out: LineObject = { ...base(r), kind: 'line', stroke };
  const start = cap(r.start), end = cap(r.end);
  if (start) out.start = start;
  if (end) out.end = end;
  const from = attachment(r.from), to = attachment(r.to);
  if (from) out.from = from;
  if (to) out.to = to;
  return out;
}

const SIDES: readonly ConnectorSide[] = ['auto', 'n', 'e', 's', 'w'];

/** 连接线一端接的元素。接的元素是否还在由 core/objects/connector.ts 在整页范围里检查 */
function attachment(raw: unknown): LineAttachment | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  if (typeof r.id !== 'string' || !r.id) return undefined;
  return { id: r.id, side: SIDES.includes(r.side as ConnectorSide) ? (r.side as ConnectorSide) : 'auto' };
}

function image(r: Record<string, unknown>): ImageObject | undefined {
  if (typeof r.src !== 'string' || !r.src) return undefined;
  const out: ImageObject = { ...base(r), kind: 'image', src: r.src, h: height(r) };
  if (r.fit === 'contain') out.fit = 'contain';
  else {
    const crop = normalizeCrop(r.crop);
    if (crop) out.crop = crop;
  }
  if (isImageMask(r.mask)) out.mask = r.mask;
  else if (finite(r.radius) && r.radius > 0) out.radius = round3(clamp(r.radius, 0, Math.min(out.w, out.h) / 2));
  const stroke = normalizeStroke(r.stroke);
  if (stroke) out.stroke = stroke;
  const shadow = normalizeShadow(r.shadow);
  if (shadow) out.shadow = shadow;
  const filter = normalizeImageFilter(r.filter);
  if (filter) out.filter = filter;
  if (finite(r.feather) && r.feather > 0) out.feather = round3(clamp(r.feather, 0, Math.min(FEATHER_MAX, Math.min(out.w, out.h) / 2)));
  return out;
}

/** 视频：文件必须在素材库里（asset:），没量出时长的丢掉 */
function video(r: Record<string, unknown>): VideoObject | undefined {
  if (typeof r.src !== 'string' || !isAssetRef(r.src) || !finite(r.length) || r.length <= 0) return undefined;
  const out: VideoObject = { ...base(r), kind: 'video', src: r.src, h: height(r), length: round3(Math.min(VIDEO_LENGTH_MAX, r.length)) };
  if (typeof r.poster === 'string' && r.poster.startsWith('data:image/')) out.poster = r.poster;
  const range = videoRange({ length: out.length, trimStart: finite(r.trimStart) ? r.trimStart : undefined, trimEnd: finite(r.trimEnd) ? r.trimEnd : undefined });
  if (range.start > 0) out.trimStart = round3(range.start);
  if (range.end < out.length) out.trimEnd = round3(range.end);
  if (r.loop === true) out.loop = true;
  if (r.muted === true) out.muted = true;
  if (r.fit === 'contain') out.fit = 'contain';
  if (finite(r.radius) && r.radius > 0) out.radius = round3(clamp(r.radius, 0, Math.min(out.w, out.h) / 2));
  const shadow = normalizeShadow(r.shadow);
  if (shadow) out.shadow = shadow;
  return out;
}

/** 3D 模型：src 是素材库里的 .glb，或者空字符串（示意产品） */
function model(r: Record<string, unknown>): ModelObject | undefined {
  if (typeof r.src !== 'string' || (r.src !== '' && !isAssetRef(r.src))) return undefined;
  const out: ModelObject = { ...base(r), kind: 'model', src: r.src, h: height(r) };
  if (finite(r.yaw)) out.yaw = normalizeRotation(r.yaw);
  if (finite(r.pitch)) out.pitch = Math.round(clamp(r.pitch, -MODEL_PITCH_LIMIT, MODEL_PITCH_LIMIT));
  if (finite(r.spin) && r.spin !== 0) { const v = Math.round(clamp(r.spin, -MODEL_SPIN_MAX, MODEL_SPIN_MAX)); if (v) out.spin = v; }
  if (r.ground === false) out.ground = false;
  return out;
}

function icon(r: Record<string, unknown>): IconObject | undefined {
  if (!findIcon(r.icon)) return undefined;
  const out: IconObject = { ...base(r), kind: 'icon', icon: r.icon as string, h: height(r) };
  const color = normalizeColor(r.color);
  if (color && color !== 'accent') out.color = color;
  if (finite(r.weight)) { const v = Math.round(clamp(r.weight, ICON_WEIGHT_MIN, ICON_WEIGHT_MAX) * 100) / 100; if (v !== 1) out.weight = v; }
  return out;
}

function tableCell(raw: unknown): TableCell {
  const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const out: TableCell = { text: normalizeRich(r.text ?? '', isFontChoice) };
  const fill = normalizeColor(r.fill);
  if (fill) out.fill = fill;
  return out;
}

/**
 * 表格：行数以 cells 为准，列数取最长的一行（短的行补空格子），都不超过上限；
 * 列宽比例个数不对时平均分，行高个数不对时补缺省行高。
 */
function table(r: Record<string, unknown>): TableObject | undefined {
  if (!Array.isArray(r.cells) || !r.cells.length) return undefined;
  const rowsIn = r.cells.slice(0, TABLE_MAX_ROWS).map((row) => (Array.isArray(row) ? row : []));
  const colCount = Math.max(1, Math.min(TABLE_MAX_COLS, Math.max(...rowsIn.map((row) => row.length))));
  const cells = rowsIn.map((row) => Array.from({ length: colCount }, (_, c) => tableCell(row[c])));
  const out: TableObject = { ...base(r), kind: 'table', cols: [], rows: [], cells };
  const cols = Array.isArray(r.cols) && r.cols.length === colCount ? r.cols.map((v) => (finite(v) ? v : 0)) : Array(colCount).fill(1);
  out.cols = normalizeFractions(cols, Math.min(TABLE_COL_MIN / out.w, 1 / colCount));
  out.rows = cells.map((_, i) => {
    const v = Array.isArray(r.rows) ? r.rows[i] : undefined;
    return num(v, TABLE_ROW_MIN, TABLE_ROW_MAX, TABLE_ROW_HEIGHT);
  });
  const design = normalizeTableDesign(r.design, normalizeColor);
  if (design) out.design = design;
  const ts = normalizeTextStyle(r.textStyle, 'cell');
  if (ts) out.textStyle = ts;
  return out;
}

/** 图表：种类不认识、没有数据时整个丢掉 */
function chart(r: Record<string, unknown>): ChartObject | undefined {
  if (!isChartType(r.chart)) return undefined;
  const data = normalizeChartData(r.data, normalizeColor);
  if (!data) return undefined;
  const out: ChartObject = { ...base(r), kind: 'chart', h: height(r), chart: r.chart, data };
  const options = normalizeChartOptions(r.options, r.chart);
  if (options) out.options = options;
  if (finite(r.textSize)) { const v = round3(clamp(r.textSize, CHART_TEXT_MIN, CHART_TEXT_MAX)); if (v !== CHART_TEXT_SIZE) out.textSize = v; }
  return out;
}

/** 智能图示：版式不认识、没有条目时整个丢掉 */
function diagram(r: Record<string, unknown>): DiagramObject | undefined {
  if (!isDiagramLayout(r.layout)) return undefined;
  const items = normalizeDiagramItems(r.items);
  if (!items) return undefined;
  const out: DiagramObject = { ...base(r), kind: 'diagram', h: height(r), layout: r.layout, items };
  if (isDiagramColors(r.colors)) out.colors = r.colors;
  if (finite(r.textSize)) { const v = round3(clamp(r.textSize, DIAGRAM_TEXT_MIN, DIAGRAM_TEXT_MAX)); if (v !== DIAGRAM_TEXT_SIZE) out.textSize = v; }
  return out;
}

/** 规范化一个自由元素；种类不认识或缺少必需的内容时返回 undefined（整个丢掉） */
export function normalizeObject(raw: unknown): SlideObject | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  switch (r.kind) {
    case 'text': return text(r);
    case 'shape': return shape(r);
    case 'line': return line(r);
    case 'image': return image(r);
    case 'icon': return icon(r);
    case 'table': return table(r);
    case 'chart': return chart(r);
    case 'diagram': return diagram(r);
    case 'video': return video(r);
    case 'model': return model(r);
    default: return undefined;
  }
}

/**
 * 规范化一页的自由元素：逐个规范化，去掉重复的 id（换新 id），最多 MAX_OBJECTS 个，
 * 只有一个成员的组合解散。一个都不剩时返回 undefined。
 */
export function normalizeObjects(raw: unknown): SlideObject[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const seen = new Set<string>();
  const out: SlideObject[] = [];
  for (const item of raw) {
    if (out.length >= MAX_OBJECTS) break;
    const o = normalizeObject(item);
    if (!o) continue;
    if (seen.has(o.id)) o.id = createId();
    seen.add(o.id);
    out.push(o);
  }
  return out.length ? dissolveLoneGroups(out) : undefined;
}

/** 只剩一个成员的组合没有意义（例如删掉了组里其他元素），去掉它的组合标记 */
export function dissolveLoneGroups(objects: SlideObject[]): SlideObject[] {
  const count = new Map<string, number>();
  for (const o of objects) if (o.group) count.set(o.group, (count.get(o.group) ?? 0) + 1);
  if (![...count.values()].some((c) => c < 2)) return objects;
  return objects.map((o) => {
    if (!o.group || (count.get(o.group) ?? 0) >= 2) return o;
    const { group: _group, ...rest } = o;
    return rest as SlideObject;
  });
}
