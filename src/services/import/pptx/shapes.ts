import type {
  ImageObject, LineCap, LineObject, ShadowStyle, ShapeObject, SlideObject, StrokeStyle, TextObject,
} from '../../../core/model/types';
import { createId } from '../../../core/model/ids';
import { SHAPES } from '../../../core/objects/shapes';
import { isImageMask } from '../../../core/objects/image';
import { colorNode, fillColor, readColor, type Rgba } from './colors';
import { styleRef, type ObjectStart, type SlideScope } from './context';
import { groupMap, readXfrm, type Frame, type FrameMap, type StageBox } from './geometry';
import { CHROME_PLACEHOLDERS, cNvPr, inheritedShapes, placeholderOf, txStyleOf, type PlaceholderRef } from './placeholders';
import { readText, type ImportedText, type TextSources } from './text';
import { readTable } from './table';
import { readChart } from './chart';
import { readDiagram } from './smartart';
import { child, find, num, path, type XNode } from './xml';

/**
 * 形状树（p:spTree）→ 自由元素。
 * - 文本框、没有填充和边框的占位符 → 文本框；有填充或边框的 → 形状（里面的字跟着）；
 * - 线条、连接线 → 线条（折线、曲线连接线拉直）；图片 → 图片（带裁剪、形状蒙版）；
 * - 表格、图表、SmartArt → 表格、图表、智能图示（数据可以继续改）；
 * - 组合 → 拆开放到页面上，成员仍然是一个组合。
 * PowerPoint 的预设形状对上我们的形状；对不上的换成矩形，记在导入报告里。
 */

export const DRAWING_URI = {
  table: 'http://schemas.openxmlformats.org/drawingml/2006/table',
  chart: 'http://schemas.openxmlformats.org/drawingml/2006/chart',
  diagram: 'http://schemas.openxmlformats.org/drawingml/2006/diagram',
};

/** PowerPoint 预设形状 → 我们的形状。turn：形状要转 90°（宽高对调）或 180° 才对得上 */
const PRESETS: Record<string, { shape: string; turn?: 90 | 180 | -90 }> = {
  rect: { shape: 'rect' }, flowChartProcess: { shape: 'rect' },
  roundRect: { shape: 'round-rect' }, flowChartAlternateProcess: { shape: 'round-rect' }, round2SameRect: { shape: 'round-rect' },
  ellipse: { shape: 'ellipse' }, flowChartConnector: { shape: 'ellipse' },
  triangle: { shape: 'triangle' }, flowChartExtract: { shape: 'triangle' }, flowChartMerge: { shape: 'triangle', turn: 180 },
  rtTriangle: { shape: 'right-triangle' },
  diamond: { shape: 'diamond' }, flowChartDecision: { shape: 'diamond' },
  pentagon: { shape: 'pentagon' }, hexagon: { shape: 'hexagon' }, octagon: { shape: 'octagon' },
  parallelogram: { shape: 'parallelogram' }, flowChartInputOutput: { shape: 'parallelogram' },
  trapezoid: { shape: 'trapezoid' },
  star5: { shape: 'star' }, star4: { shape: 'star-4' },
  rightArrow: { shape: 'arrow-right' }, leftArrow: { shape: 'arrow-right', turn: 180 },
  upArrow: { shape: 'arrow-right', turn: -90 }, downArrow: { shape: 'arrow-right', turn: 90 },
  leftRightArrow: { shape: 'arrow-double' }, upDownArrow: { shape: 'arrow-double', turn: 90 },
  chevron: { shape: 'chevron' }, homePlate: { shape: 'chevron' },
  plus: { shape: 'plus' }, mathPlus: { shape: 'plus' },
  heart: { shape: 'heart' },
  wedgeRectCallout: { shape: 'bubble' }, wedgeRoundRectCallout: { shape: 'bubble' }, wedgeEllipseCallout: { shape: 'bubble' }, cloudCallout: { shape: 'bubble' },
  donut: { shape: 'ring' },
};

/** 这些预设是线 */
const LINE_PRESETS = /^(line|lineInv|straightConnector1|bentConnector[2-5]|curvedConnector[2-5])$/;

/** 左右对称的形状：只上下翻转时等于转 180° */
const MIRROR_X = new Set(['triangle', 'pentagon', 'hexagon', 'octagon', 'star', 'star-4', 'heart', 'ellipse', 'rect', 'round-rect', 'diamond', 'trapezoid', 'plus', 'ring']);
/** 上下对称的形状：只左右翻转时等于转 180° */
const MIRROR_Y = new Set(['arrow-right', 'arrow-double', 'chevron', 'ellipse', 'rect', 'round-rect', 'diamond', 'hexagon', 'octagon', 'plus', 'ring', 'star-4']);

/** 我们导出的 PowerPoint 里，没有对应预设的形状写成自定义几何、名字是形状名；读回来时按名字认 */
const SHAPE_BY_LABEL = new Map(SHAPES.map((s) => [s.label, s.id]));

/** 主题的线条样式大致的粗细（lnRef 的 idx 1～3） */
const THEME_LINE_EMU = [0, 9525, 25400, 38100];

export interface TreeOptions {
  /** 读的是版式、母版上的形状：只要装饰（非占位符）的形状 */
  decorOnly?: boolean;
}

/** 读一棵形状树 */
export async function readTree(tree: XNode | undefined, scope: SlideScope, map: FrameMap, o: TreeOptions = {}): Promise<SlideObject[]> {
  const out: SlideObject[] = [];
  for (const node of tree?.children ?? []) out.push(...(await readNode(node, scope, map, o)));
  return out;
}

async function readNode(node: XNode, scope: SlideScope, map: FrameMap, o: TreeOptions): Promise<SlideObject[]> {
  if (o.decorOnly && placeholderOf(node)) return [];
  switch (node.name) {
    case 'p:sp': return readShape(node, scope, map);
    case 'p:cxnSp': return lineOf(node, scope, map);
    case 'p:pic': {
      const img = await readPicture(node, scope, map);
      return img ? [img] : [];
    }
    case 'p:graphicFrame': return readGraphicFrame(node, scope, map);
    case 'p:grpSp': return readGroup(node, scope, map, o);
    case 'mc:AlternateContent': {
      // 兼容标记：新功能写在 Choice 里，Fallback 是旧版本也能读的写法；我们读 Fallback
      const branch = child(node, 'mc:Fallback') ?? child(node, 'mc:Choice');
      const out: SlideObject[] = [];
      for (const c of branch?.children ?? []) out.push(...(await readNode(c, scope, map, o)));
      return out;
    }
    case 'p:contentPart':
      scope.report.skip('墨迹（手写笔迹）');
      return [];
    default:
      return [];
  }
}

async function readGroup(node: XNode, scope: SlideScope, map: FrameMap, o: TreeOptions): Promise<SlideObject[]> {
  const inner = groupMap(path(node, 'p:grpSpPr/a:xfrm'), map);
  const members: SlideObject[] = [];
  for (const c of node.children) {
    if (c.name === 'p:nvGrpSpPr' || c.name === 'p:grpSpPr') continue;
    members.push(...(await readNode(c, scope, inner, o)));
  }
  if (members.length < 2) return members;
  // 嵌套的组合拍平成一层：整个组合一起选中、一起移动
  const group = createId();
  return members.map((m) => ({ ...m, group }));
}

// ---------- 公共部分 ----------

function baseOf(box: StageBox, node: XNode): ObjectStart {
  const out: ObjectStart = { id: createId(), x: box.x, y: box.y, w: box.w };
  if (box.rotation) out.rotation = box.rotation;
  if (cNvPr(node)?.attrs.hidden === '1') out.hidden = true;
  return out;
}

const FILL_TAGS = ['a:noFill', 'a:solidFill', 'a:gradFill', 'a:blipFill', 'a:pattFill', 'a:grpFill'];
const fillOf = (spPr: XNode | undefined) => spPr?.children.find((c) => FILL_TAGS.includes(c.name));

/** 填充：形状自己写的，没写就按形状样式（fillRef） */
function readFill(spPrs: readonly (XNode | undefined)[], node: XNode, scope: SlideScope): { kind: 'none' } | { kind: 'color'; color: Rgba } | { kind: 'image'; fill: XNode } {
  for (const spPr of spPrs) {
    const f = fillOf(spPr);
    if (!f) continue;
    if (f.name === 'a:noFill' || f.name === 'a:grpFill') return { kind: 'none' };
    if (f.name === 'a:blipFill') return { kind: 'image', fill: f };
    const c = fillColor(f, scope.master.theme);
    return c ? { kind: 'color', color: c } : { kind: 'none' };
  }
  const ref = styleRef(node, 'a:fillRef', scope);
  return ref && ref.idx > 0 && ref.color ? { kind: 'color', color: ref.color } : { kind: 'none' };
}

/** 边框、线条：形状自己写的 a:ln，没写就按形状样式（lnRef） */
function readStroke(spPrs: readonly (XNode | undefined)[], node: XNode, scope: SlideScope): StrokeStyle | undefined {
  const ln = spPrs.map((s) => child(s, 'a:ln')).find((l) => !!l);
  const ref = styleRef(node, 'a:lnRef', scope);
  const fill = fillOf(ln);
  if (fill?.name === 'a:noFill') return undefined;
  const color = fill ? fillColor(fill, scope.master.theme) : ref && ref.idx > 0 ? ref.color : undefined;
  if (!color) return undefined;
  const width = num(ln, 'w') ?? THEME_LINE_EMU[Math.min(3, ref?.idx ?? 1)] ?? 9525;
  const out: StrokeStyle = { color: color.hex, width: Math.max(0.005, scope.page.len(width)) };
  const dash = child(ln, 'a:prstDash')?.attrs.val ?? '';
  if (/dot/i.test(dash)) out.dash = 'dot';
  else if (/dash/i.test(dash)) out.dash = 'dash';
  return out;
}

/** 外阴影 → 投影 */
function readShadow(spPr: XNode | undefined, scope: SlideScope): ShadowStyle | undefined {
  const sh = path(spPr, 'a:effectLst/a:outerShdw');
  if (!sh) return undefined;
  const c = readColor(colorNode(sh), scope.master.theme);
  if (!c) return undefined;
  const dist = scope.page.len(num(sh, 'dist', 0)!);
  const dir = (num(sh, 'dir', 0)! / 60000) * (Math.PI / 180);
  return { color: c.hex, opacity: c.alpha, blur: scope.page.len(num(sh, 'blurRad', 0)!), dx: dist * Math.cos(dir), dy: dist * Math.sin(dir) };
}

/** 框缩进文字边距后的样子（边距在框自己的方向上，框转了角度时中心也跟着偏） */
function insetBox(box: StageBox, inset: ImportedText['inset']): StageBox {
  const [l, t, r, b] = inset;
  const w = Math.max(0.05, box.w - l - r);
  const h = Math.max(0.05, box.h - t - b);
  const sx = (l - r) / 2, sy = (t - b) / 2;
  const a = (box.rotation * Math.PI) / 180;
  // 屏幕坐标（y 向下）里顺时针转，再换回舞台坐标（y 向上）
  const rx = sx * Math.cos(a) - sy * Math.sin(a);
  const ry = sx * Math.sin(a) + sy * Math.cos(a);
  return { x: box.x + rx, y: box.y - ry, w, h, rotation: box.rotation };
}

/** 占位符的文字样式来源：自己、版式、母版、母版的标题或正文样式；普通形状是演示文稿的缺省样式 */
function textSources(node: XNode, ph: PlaceholderRef | undefined, inherited: readonly XNode[], scope: SlideScope): TextSources {
  const own = path(node, 'p:txBody/a:lstStyle');
  const lists = [own, ...inherited.map((n) => path(n, 'p:txBody/a:lstStyle'))];
  const defaults = ph ? [path(scope.master.xml, `p:txStyles/${txStyleOf(ph)}`)] : [scope.defaultTextStyle, path(scope.master.xml, 'p:txStyles/p:otherStyle')];
  const font = styleRef(node, 'a:fontRef', scope);
  return {
    lists,
    defaults,
    bodies: inherited.map((n) => path(n, 'p:txBody/a:bodyPr')),
    fontRef: font ? { color: font.color, major: font.idx === 1 } : undefined,
  };
}

// ---------- 形状、文本框 ----------

async function readShape(node: XNode, scope: SlideScope, map: FrameMap): Promise<SlideObject[]> {
  const ph = placeholderOf(node);
  if (ph && CHROME_PLACEHOLDERS.has(ph.type)) return [];
  const inherited = inheritedShapes(ph, scope.layout, scope.master.xml);
  const spPrs = [child(node, 'p:spPr'), ...inherited.map((n) => child(n, 'p:spPr'))];
  const raw = spPrs.map((s) => readXfrm(child(s, 'a:xfrm'))).find((f) => !!f);
  if (!raw) return [];
  const frame = map(raw);
  const geom = spPrs.map((s) => child(s, 'a:prstGeom') ?? child(s, 'a:custGeom')).find((g) => !!g);
  const prst = geom?.name === 'a:custGeom' ? '' : geom?.attrs.prst ?? 'rect';
  if (LINE_PRESETS.test(prst)) return lineOf(node, scope, map);

  const fill = readFill(spPrs, node, scope);
  const stroke = readStroke(spPrs, node, scope);
  const body = child(node, 'p:txBody');
  const text = readText(body, textSources(node, ph, inherited, scope), scope);
  const box = scope.page.box(frame);

  if (fill.kind === 'image') {
    const img = await imageFrom(fill.fill, node, box, scope, prst, stroke);
    const out: SlideObject[] = img ? [img] : [];
    if (!text.empty) out.push(textBox(node, box, text));
    return out;
  }
  // 占位符的空框（"单击此处添加标题"）在放映时本来就看不见
  if (fill.kind === 'none' && !stroke) return text.empty ? [] : [textBox(node, box, text)];

  const spec = shapeSpec(prst, node, scope);
  const shapeBox = turned(box, spec.shape, spec.turn, frame, scope);
  const shape: ShapeObject = { ...baseOf(shapeBox, node), kind: 'shape', shape: spec.shape, h: shapeBox.h };
  shape.fill = fill.kind === 'color' ? fill.color.hex : 'none';
  if (fill.kind === 'color' && fill.color.alpha < 1 && text.empty) shape.opacity = fill.color.alpha;
  if (stroke) shape.stroke = stroke;
  if (spec.shape === 'round-rect') shape.radius = roundRectRadius(geom, box);
  const shadow = readShadow(spPrs[0], scope);
  if (shadow) shape.shadow = shadow;
  if (!text.empty) {
    shape.text = text.text;
    shape.textStyle = text.style;
  }
  return [shape];
}

function textBox(node: XNode, box: StageBox, text: ImportedText): TextObject {
  const inner = insetBox(box, text.inset);
  const out: TextObject = { ...baseOf(inner, node), kind: 'text', text: text.text, style: text.style };
  // 自动调整高度的文本框跟着文字走；其他的保留框高（竖直居中、靠下才对得上）
  const autoFit = !!find(child(node, 'p:txBody'), 'a:spAutoFit');
  if (!autoFit) out.h = inner.h;
  return out;
}

/** 预设形状对应的我们的形状；对不上的换成矩形 */
function shapeSpec(prst: string, node: XNode, scope: SlideScope): { shape: string; turn?: 90 | 180 | -90 } {
  const hit = PRESETS[prst];
  if (hit) return hit;
  const byName = SHAPE_BY_LABEL.get(cNvPr(node)?.attrs.name ?? '');
  if (byName) return { shape: byName };
  scope.report.approximate(prst ? '少见的形状（换成了矩形）' : '自定义形状（换成了矩形）');
  return { shape: 'rect' };
}

/**
 * 形状要转一下才对得上（向左的箭头 = 向右的箭头转 180°），再加上翻转：
 * 两个方向都翻等于转 180°；只翻一个方向时，按另一个方向对称的形状等于转 180°，按这个方向对称的形状不变。
 */
function turned(box: StageBox, shape: string, turn: 90 | 180 | -90 | undefined, f: Frame, scope: SlideScope): StageBox {
  let rotation = box.rotation;
  let { w, h } = box;
  if (turn === 90 || turn === -90) [w, h, rotation] = [box.h, box.w, rotation + turn];
  else if (turn === 180) rotation += 180;
  if (f.flipH && f.flipV) rotation += 180;
  else if (f.flipH || f.flipV) {
    const [same, other] = f.flipH ? [MIRROR_X, MIRROR_Y] : [MIRROR_Y, MIRROR_X];
    if (!same.has(shape)) {
      if (other.has(shape)) rotation += 180;
      else scope.report.approximate('翻转的形状（没有翻转）');
    }
  }
  return { ...box, w, h, rotation };
}

/** 圆角矩形的圆角：调节值 adj 是短边的比例（十万分之一），缺省 16667 */
function roundRectRadius(geom: XNode | undefined, box: StageBox): number {
  const gd = child(child(geom, 'a:avLst'), 'a:gd');
  const adj = Number(/val\s+(-?\d+)/.exec(gd?.attrs.fmla ?? '')?.[1] ?? 16667);
  return Math.max(0, Math.min(50000, adj) / 100000) * Math.min(box.w, box.h);
}

// ---------- 线条 ----------

const CAPS: Record<string, LineCap> = { triangle: 'arrow', arrow: 'arrow', stealth: 'arrow', oval: 'dot', diamond: 'dot' };
const capOf = (n: XNode | undefined): LineCap | undefined => CAPS[n?.attrs.type ?? ''];

function lineOf(node: XNode, scope: SlideScope, map: FrameMap): SlideObject[] {
  const spPr = child(node, 'p:spPr');
  const raw = readXfrm(child(spPr, 'a:xfrm'));
  if (!raw) return [];
  const f = map(raw);
  const prst = child(spPr, 'a:prstGeom')?.attrs.prst ?? 'line';
  if (/^(bent|curved)Connector/.test(prst)) scope.report.approximate('折线、曲线连接线（拉成了直线）');
  // 线从框的一角画到对角；翻转决定从哪个角到哪个角，再绕中心转
  const hx0 = ((f.flipH ? -1 : 1) * f.cx) / 2;
  const hy0 = ((f.flipV ? -1 : 1) * f.cy) / 2;
  const a = (f.rot * Math.PI) / 180;
  const hx = hx0 * Math.cos(a) - hy0 * Math.sin(a);
  const hy = hx0 * Math.sin(a) + hy0 * Math.cos(a);
  const [x, y] = scope.page.point(f.x + f.cx / 2, f.y + f.cy / 2);
  const length = scope.page.len(2 * Math.hypot(hx, hy));
  if (length < 0.01) return [];
  const stroke = readStroke([spPr], node, scope) ?? { color: scope.master.theme.get('tx1') ?? '#000000', width: scope.page.len(9525) };
  const out: LineObject = { ...baseOf({ x, y, w: length, h: 0, rotation: (Math.atan2(hy, hx) * 180) / Math.PI }, node), kind: 'line', stroke };
  const ln = child(spPr, 'a:ln');
  const start = capOf(child(ln, 'a:headEnd'));
  const end = capOf(child(ln, 'a:tailEnd'));
  if (start) out.start = start;
  if (end) out.end = end;
  return [out];
}

// ---------- 图片 ----------

const MIME: Record<string, string> = {
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', jpe: 'image/jpeg', gif: 'image/gif', bmp: 'image/bmp',
  webp: 'image/webp', svg: 'image/svg+xml',
};

/** 图片部件 → data URL；浏览器显示不了的格式（EMF、WMF、TIFF）记进报告 */
export async function imageData(rId: string | undefined, scope: SlideScope): Promise<string | undefined> {
  const target = scope.pkg.target(scope.part, rId);
  const bytes = target ? scope.pkg.bytes(target) : undefined;
  if (!target || !bytes) return undefined;
  const ext = target.slice(target.lastIndexOf('.') + 1).toLowerCase();
  const mime = MIME[ext];
  if (!mime) {
    scope.report.skip(ext === 'emf' || ext === 'wmf' ? '矢量图元文件（EMF、WMF 图片）' : `${ext.toUpperCase()} 格式的图片`);
    return undefined;
  }
  return scope.image(bytes, mime);
}

async function readPicture(node: XNode, scope: SlideScope, map: FrameMap, frameOverride?: Frame): Promise<ImageObject | undefined> {
  const ph = placeholderOf(node);
  const inherited = inheritedShapes(ph, scope.layout, scope.master.xml);
  const spPrs = [child(node, 'p:spPr'), ...inherited.map((n) => child(n, 'p:spPr'))];
  const raw = frameOverride ?? spPrs.map((s) => readXfrm(child(s, 'a:xfrm'))).find((f) => !!f);
  if (!raw) return undefined;
  if (find(child(node, 'p:nvPicPr'), 'a:videoFile') || find(child(node, 'p:nvPicPr'), 'p14:media')) scope.report.approximate('视频（只导入了封面图）');
  else if (find(child(node, 'p:nvPicPr'), 'a:audioFile')) {
    scope.report.skip('音频');
    return undefined;
  }
  const box = scope.page.box(map(raw));
  const prst = spPrs.map((s) => child(s, 'a:prstGeom')).find((g) => !!g)?.attrs.prst ?? 'rect';
  return imageFrom(child(node, 'p:blipFill'), node, box, scope, prst, readStroke(spPrs, node, scope), readShadow(spPrs[0], scope));
}

async function imageFrom(
  blipFill: XNode | undefined, node: XNode, box: StageBox, scope: SlideScope, prst: string, stroke?: StrokeStyle, shadow?: ShadowStyle,
): Promise<ImageObject | undefined> {
  const src = await imageData(child(blipFill, 'a:blip')?.attrs['r:embed'], scope);
  if (!src) return undefined;
  const img: ImageObject = { ...baseOf(box, node), kind: 'image', src, h: box.h };
  // 裁剪：srcRect 是四边各裁掉多少（十万分之一）。框的形状和留下的部分一样时，正好是"铺满后放大、对准中心"
  const rect = child(blipFill, 'a:srcRect');
  if (rect) {
    const side = (k: string) => Math.max(0, num(rect, k, 0)! / 100000);
    const [l, t, r, b] = [side('l'), side('t'), side('r'), side('b')];
    const visW = Math.max(0.01, 1 - l - r), visH = Math.max(0.01, 1 - t - b);
    if (l || t || r || b) img.crop = { x: l + visW / 2, y: t + visH / 2, zoom: 1 / Math.max(visW, visH) };
  }
  const spec = PRESETS[prst];
  if (spec && isImageMask(spec.shape)) img.mask = spec.shape;
  else if (spec?.shape === 'round-rect') img.radius = Math.min(box.w, box.h) * 0.16667;
  const alpha = child(child(blipFill, 'a:blip'), 'a:alphaModFix');
  if (alpha) img.opacity = num(alpha, 'amt', 100000)! / 100000;
  if (stroke) img.stroke = stroke;
  if (shadow) img.shadow = shadow;
  scope.report.images++;
  return img;
}

// ---------- 表格、图表、SmartArt ----------

async function readGraphicFrame(node: XNode, scope: SlideScope, map: FrameMap): Promise<SlideObject[]> {
  const raw = readXfrm(child(node, 'p:xfrm'));
  if (!raw) return [];
  const frame = map(raw);
  const box = scope.page.box(frame);
  const data = path(node, 'a:graphic/a:graphicData');
  const base = baseOf(box, node);
  switch (data?.attrs.uri) {
    case DRAWING_URI.table: {
      const t = readTable(child(data, 'a:tbl'), base, box.h, scope);
      return t ? [t] : [];
    }
    case DRAWING_URI.chart: {
      const c = readChart(scope.pkg.target(scope.part, child(data, 'c:chart')?.attrs['r:id']), base, box.h, scope);
      return c ? [c] : [];
    }
    case DRAWING_URI.diagram: {
      const d = readDiagram(child(data, 'dgm:relIds'), base, box.h, scope);
      return d ? [d] : [];
    }
  }
  // 嵌入的对象（Excel 表格、公式……）：有预览图就导入预览图
  const preview = find(data, 'p:pic');
  if (preview) {
    const img = await readPicture(preview, scope, map, raw);
    if (img) {
      scope.report.approximate('嵌入的对象（导入成了图片）');
      return [img];
    }
  }
  scope.report.skip('嵌入的对象（OLE）');
  return [];
}
