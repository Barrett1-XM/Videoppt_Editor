import type {
  ChartOptions, ColorValue, DiagramColors, GlowStyle, GradientFill, ImageFilter, InnerShadowStyle, LineCap, RichText, RunFormat, ShadowStyle,
  SlideObject, StrokeStyle, TableDesign, TextEffect, TextStyle,
} from '../model/types';
import { formatOf, mapFormats } from '../richtext/rich';

/**
 * 格式刷：从一个自由元素上"刷"下它的格式，再刷到别的元素上——内容、位置、大小不变，只换样子。
 *
 * 格式按"方面"记：文字（文字样式 + 第一个字的格式）、填充、描边、投影、圆角、线头、图标颜色、表格样式……
 * 刷到别的种类上时，只用对方有的方面（形状的文字格式可以刷到文本框上，文本框刷到形状上只改形状里的字）。
 * 每个方面用 { value } 包一层：value 为 undefined 表示"源元素没有设置"，刷过去也清掉对方的设置。
 */
export interface ObjectFormat {
  /** 从什么元素上刷下来的（界面提示用） */
  source: SlideObject['kind'];
  opacity?: number;
  text?: { style: TextStyle; run: RunFormat };
  fill?: { value?: ColorValue };
  stroke?: { value?: StrokeStyle };
  shadow?: { value?: ShadowStyle };
  radius?: { value?: number };
  caps?: { start?: LineCap; end?: LineCap };
  icon?: { color?: ColorValue; weight?: number };
  table?: { design?: TableDesign };
  diagram?: { colors?: DiagramColors; textSize?: number };
  chart?: { options: Omit<ChartOptions, 'title' | 'unit'>; textSize?: number };
  /** 文字特效（v1.16） */
  textEffect?: { value?: TextEffect };
  /** 形状效果（v1.16）：渐变、玻璃、发光边、内阴影 */
  shapeEffects?: { gradient?: GradientFill; glass?: number; glow?: GlowStyle; innerShadow?: InnerShadowStyle };
  /** 图片调色和柔化边缘（v1.16） */
  picture?: { filter?: ImageFilter; feather?: number };
}

/** 富文本里第一个有字的那一截的格式（都没有字时用第一截的） */
function firstRun(rt: RichText | undefined): RunFormat {
  const runs = rt?.flatMap((p) => p.runs) ?? [];
  const r = runs.find((x) => x.text) ?? runs[0];
  return r ? formatOf(r) : {};
}

/** 从一个元素上刷下格式 */
export function copyFormat(o: SlideObject): ObjectFormat {
  // 不透明度 1 就是缺省值
  const f: ObjectFormat = { source: o.kind, opacity: o.opacity === 1 ? undefined : o.opacity };
  switch (o.kind) {
    case 'text':
      f.text = { style: o.style, run: firstRun(o.text) };
      f.textEffect = { value: o.effect };
      break;
    case 'shape':
      f.fill = { value: o.fill };
      f.stroke = { value: o.stroke };
      f.shadow = { value: o.shadow };
      f.radius = { value: o.radius };
      f.shapeEffects = { gradient: o.gradient, glass: o.glass, glow: o.glow, innerShadow: o.innerShadow };
      if (o.textStyle) f.text = { style: o.textStyle, run: firstRun(o.text) };
      break;
    case 'line':
      f.stroke = { value: o.stroke };
      f.caps = { start: o.start, end: o.end };
      break;
    case 'image':
      f.stroke = { value: o.stroke };
      f.shadow = { value: o.shadow };
      f.radius = { value: o.radius };
      f.picture = { filter: o.filter, feather: o.feather };
      break;
    case 'video':
      f.shadow = { value: o.shadow };
      f.radius = { value: o.radius };
      break;
    case 'model':
      break;
    case 'icon':
      f.icon = { color: o.color, weight: o.weight };
      break;
    case 'table':
      f.table = { design: o.design };
      if (o.textStyle) f.text = { style: o.textStyle, run: firstRun(o.cells[0]?.[0]?.text) };
      break;
    case 'chart': {
      const { title: _t, unit: _u, ...options } = o.options ?? {};
      f.chart = { options, textSize: o.textSize };
      break;
    }
    case 'diagram':
      f.diagram = { colors: o.colors, textSize: o.textSize };
      break;
  }
  return f;
}

/** 给对象设一个可选字段：undefined 时去掉 */
function put<T extends object, K extends keyof T>(o: T, key: K, value: T[K] | undefined): T {
  const next = { ...o };
  if (value === undefined) delete next[key];
  else next[key] = value;
  return next;
}

/** 整段文字都换成同一种字的格式（加粗、颜色、字号……统一成刷下来的样子） */
const restyle = (rt: RichText, run: RunFormat): RichText => mapFormats(rt, () => ({ ...run }));

/**
 * 把格式刷到一个元素上；对方用不上的方面跳过。什么都没变时返回原对象。
 * 线条的描边刷到形状上时只换颜色和虚线，线宽保持形状自己的（细线条的 0.02 刷到大形状上会看不见边）。
 */
export function applyFormat(o: SlideObject, f: ObjectFormat): SlideObject {
  let next: SlideObject = put(o, 'opacity', f.opacity);
  const stroke = (current: StrokeStyle | undefined): StrokeStyle | undefined => {
    const v = f.stroke!.value;
    if (!v || f.source !== 'line' || o.kind === 'line' || !current) return v;
    return { ...v, width: current.width };
  };
  switch (next.kind) {
    case 'text':
      if (f.text) next = { ...next, style: f.text.style, text: restyle(next.text, f.text.run) };
      if (f.textEffect) next = put(next, 'effect', f.textEffect.value);
      break;
    case 'shape':
      if (f.fill) next = put(next, 'fill', f.fill.value);
      if (f.stroke) next = put(next, 'stroke', stroke(next.stroke));
      if (f.shadow) next = put(next, 'shadow', f.shadow.value);
      if (f.radius) next = put(next, 'radius', f.radius.value);
      if (f.shapeEffects) {
        const e = f.shapeEffects;
        next = put(put(put(put(next, 'gradient', e.gradient), 'glass', e.glass), 'glow', e.glow), 'innerShadow', e.innerShadow);
      }
      if (f.text) {
        next = put(next, 'textStyle', f.text.style);
        if (next.text) next = { ...next, text: restyle(next.text, f.text.run) };
      }
      break;
    case 'line':
      if (f.stroke?.value) next = { ...next, stroke: f.source === 'line' ? f.stroke.value : { ...f.stroke.value, width: next.stroke.width } };
      if (f.caps) next = put(put(next, 'start', f.caps.start), 'end', f.caps.end);
      break;
    case 'image':
      if (f.stroke) next = put(next, 'stroke', stroke(next.stroke));
      if (f.shadow) next = put(next, 'shadow', f.shadow.value);
      if (f.radius) next = put(next, 'radius', f.radius.value);
      if (f.picture) next = put(put(next, 'filter', f.picture.filter), 'feather', f.picture.feather);
      break;
    case 'video':
      if (f.shadow) next = put(next, 'shadow', f.shadow.value);
      if (f.radius) next = put(next, 'radius', f.radius.value);
      break;
    case 'model':
      break;
    case 'icon':
      if (f.icon) next = put(put(next, 'color', f.icon.color), 'weight', f.icon.weight);
      else if (f.fill?.value && f.fill.value !== 'none') next = { ...next, color: f.fill.value };
      break;
    case 'table':
      if (f.table) next = put(next, 'design', f.table.design);
      if (f.text) {
        const run = f.text.run;
        next = put(next, 'textStyle', f.text.style);
        next = { ...next, cells: next.cells.map((row) => row.map((cell) => ({ ...cell, text: restyle(cell.text, run) }))) };
      }
      break;
    case 'chart':
      if (f.chart) {
        const keep = { title: next.options?.title, unit: next.options?.unit };
        const options = { ...f.chart.options, ...Object.fromEntries(Object.entries(keep).filter(([, v]) => v !== undefined)) };
        next = put(put(next, 'options', Object.keys(options).length ? options : undefined), 'textSize', f.chart.textSize);
      }
      break;
    case 'diagram':
      if (f.diagram) next = put(put(next, 'colors', f.diagram.colors), 'textSize', f.diagram.textSize);
      break;
  }
  return JSON.stringify(next) === JSON.stringify(o) ? o : next;
}

/** 这份格式刷到这个元素上会不会有变化（界面上提示"刷不上"用） */
export const formatApplies = (o: SlideObject, f: ObjectFormat) => applyFormat(o, f) !== o;
