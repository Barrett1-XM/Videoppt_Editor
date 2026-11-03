import type {
  IconObject, ImageObject, LineCap, LineObject, ModelObject, ShadowStyle, ShapeObject, SlideObject, StrokeStyle, TextObject, VideoObject,
} from '../../../core/model/types';
import { applyImageFilter } from '../../../core/objects/imageFilter';
import { snapshotObject } from '../../../engine/objects/snapshot';
import { STAGE } from '../../../core/layout/stage';
import { lineEnds, objectBox, toWorld, type Box } from '../../../core/objects/geometry';
import { objectLabel } from '../../../core/objects/items';
import { cropSource, canCrop } from '../../../core/objects/image';
import { resolveTextStyle } from '../../../core/objects/text';
import { shapeTextBox } from '../../../core/objects/shapes';
import { ICON_BOX, ICON_STROKE, findIcon } from '../../../core/icons/catalog';
import { loadImage } from '../../../engine/assets';
import { layoutRich, loadRichFonts } from '../../../engine/objects/text';
import type { SlideContext } from './context';
import { geometry, roundRectGeometry, textInset } from './geometry';
import { anchorOf, gradFill, textBody } from './text';
import { angle, color, emu, esc, pagePoint, solidFill, xfrm, type PptxPage } from './xml';
import { tableXml } from './table';
import { chartXml } from './chart';
import { diagramXml } from './diagram';

/**
 * 自由元素 → PowerPoint 对象。文字、形状、线条、图片、表格、图表、智能图示都是 PowerPoint 里可以直接改的对象；
 * 图标转成高清图片（PowerPoint 没有对应的线条图标）。同一组合的元素放进 PowerPoint 的组合里。
 */

/** 一个对象的 XML 和它在幻灯片上占的范围（EMU，组合要用） */
export interface Shape {
  xml: string;
  bounds: [number, number, number, number];
}

/** 图片按 1080p 的两倍清晰度画（放大、打印都清楚） */
const RASTER_PX_PER_UNIT = (1080 / STAGE.h) * 2;

export async function objectsXml(objects: readonly SlideObject[], ctx: SlideContext): Promise<string> {
  const out: string[] = [];
  for (let i = 0; i < objects.length;) {
    const o = objects[i];
    if (!o.group) {
      const s = await objectXml(o, ctx);
      if (s) out.push(s.xml);
      i++;
      continue;
    }
    // 组合里的元素在数组里是相邻的
    let j = i;
    while (j < objects.length && objects[j].group === o.group) j++;
    const members = (await Promise.all(objects.slice(i, j).map((m) => objectXml(m, ctx)))).filter((s): s is Shape => !!s);
    if (members.length) out.push(groupXml(members, ctx).xml);
    i = j;
  }
  return out.join('');
}

export async function objectXml(o: SlideObject, ctx: SlideContext): Promise<Shape | null> {
  switch (o.kind) {
    case 'text': return textXml(o, ctx);
    case 'shape': return shapeXml(o, ctx);
    case 'line': return lineXml(o, ctx);
    case 'image': return imageXml(o, ctx);
    case 'icon': return iconXml(o, ctx);
    case 'table': return tableXml(o, ctx);
    case 'chart': return chartXml(o, ctx);
    case 'diagram': return diagramXml(o, ctx);
    case 'video': return videoXml(o, ctx);
    case 'model': return modelXml(o, ctx);
  }
}

// ---------- 公共部分 ----------

/** <p:cNvPr>：id、名字（PowerPoint 的选择窗格里显示）、隐藏。是自由元素本身时记下它的形状 id */
export function nonVisual(o: Pick<SlideObject, 'hidden' | 'name'> & Partial<SlideObject>, ctx: SlideContext, fallback?: string): string {
  const name = o.name ?? (o.kind ? objectLabel(o as SlideObject) : fallback ?? '对象');
  const id = ctx.nextId();
  if (o.id && !ctx.shapeIds.has(o.id)) ctx.shapeIds.set(o.id, id);
  return `<p:cNvPr id="${id}" name="${esc(name)}"${o.hidden ? ' hidden="1"' : ''}/>`;
}

/** 旋转后的框占的范围（EMU，左上角原点） */
export function boundsOf(box: Box, page: PptxPage): Shape['bounds'] {
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sy]) => pagePoint(page, ...toWorld(box, [(sx * box.w) / 2, (sy * box.h) / 2])));
  const xs = corners.map(([x]) => x);
  const ys = corners.map(([, y]) => y);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

export function lineProps(stroke: StrokeStyle | undefined, ctx: SlideContext, opacity: number, caps = ''): string {
  if (!stroke || stroke.width <= 0) return '<a:ln><a:noFill/></a:ln>';
  const dash = stroke.dash === 'dash' ? '<a:prstDash val="dash"/>' : stroke.dash === 'dot' ? '<a:prstDash val="sysDot"/>' : '';
  return `<a:ln w="${emu(stroke.width)}" cap="rnd">${solidFill(ctx.resolve(stroke.color), opacity)}${dash}<a:round/>${caps}</a:ln>`;
}

/** 投影：偏移换成距离和方向（向下为正，和 PowerPoint 一样） */
export function shadowEffect(shadow: ShadowStyle | undefined, ctx: SlideContext, opacity: number): string {
  if (!shadow) return '';
  const dist = emu(Math.hypot(shadow.dx, shadow.dy));
  const dir = angle((Math.atan2(shadow.dy, shadow.dx) * 180) / Math.PI);
  return `<a:effectLst><a:outerShdw blurRad="${emu(shadow.blur)}" dist="${dist}" dir="${dir}" algn="ctr" rotWithShape="0">`
    + `${color(ctx.resolve(shadow.color), shadow.opacity * opacity)}</a:outerShdw></a:effectLst>`;
}

const boxOf = (o: SlideObject, h: number) => objectBox(o, h);

// ---------- 文字 ----------

/** 文本框的实际高度：按画面上的排版量（框可以被拉得比字高） */
async function textHeight(o: TextObject, ctx: SlideContext) {
  const s = resolveTextStyle(o.style, 'box');
  await loadRichFonts(o.text, s, ctx.style);
  const fit = layoutRich(o.text, s, o.w, ctx.style).height;
  return { fit, h: Math.max(fit, o.h ?? 0) };
}

async function textXml(o: TextObject, ctx: SlideContext): Promise<Shape> {
  const base = resolveTextStyle(o.style, 'box');
  const { fit, h } = await textHeight(o, ctx);
  const box = boxOf(o, h);
  const body = textBody(o.text, base, { ...ctx, opacity: o.opacity ?? 1, effect: o.effect }, { anchor: anchorOf(base.valign), autoFit: !o.h || o.h <= fit });
  const xml = `<p:sp><p:nvSpPr>${nonVisual(o, ctx)}<p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr>`
    + `<p:spPr>${xfrm(box, ctx.page, o.rotation)}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/></p:spPr>${body}</p:sp>`;
  return { xml, bounds: boundsOf(box, ctx.page) };
}

// ---------- 形状 ----------

function shapeXml(o: ShapeObject, ctx: SlideContext): Shape {
  const opacity = o.opacity ?? 1;
  const box = boxOf(o, o.h);
  const fill = shapeFill(o, ctx, opacity);
  const base = resolveTextStyle(o.textStyle, 'shape');
  const area = shapeTextBox(o.shape);
  const inset = textInset(o.shape, o.w, o.h, [area.x * o.w, area.y * o.h, (1 - area.x - area.w) * o.w, (1 - area.y - area.h) * o.h], o.radius);
  const text = o.text?.length ? o.text : [{ runs: [] }];
  const body = textBody(text, base, { ...ctx, opacity }, { anchor: anchorOf(base.valign), inset });
  const xml = `<p:sp><p:nvSpPr>${nonVisual(o, ctx)}<p:cNvSpPr/><p:nvPr/></p:nvSpPr>`
    + `<p:spPr>${xfrm(box, ctx.page, o.rotation)}${geometry(o.shape, o.w, o.h, o.radius)}${fill}${lineProps(o.stroke, ctx, opacity)}${shapeEffects(o, ctx, opacity)}</p:spPr>`
    + `${body}</p:sp>`;
  return { xml, bounds: boundsOf(box, ctx.page) };
}

/** 形状的填充：纯色、渐变（从填充色到 gradient.to），玻璃按通透程度降低不透明度 */
function shapeFill(o: ShapeObject, ctx: SlideContext, opacity: number): string {
  if (o.fill === 'none') return '<a:noFill/>';
  const from = ctx.resolve(o.fill ?? 'accent');
  const k = opacity * (o.glass ? 0.5 - o.glass * 0.4 : 1);
  return o.gradient ? gradFill([[0, from], [1, ctx.resolve(o.gradient.to)]], o.gradient.angle, k) : solidFill(from, k);
}

/** 形状的效果：发光边（glow）、内阴影（innerShdw）、投影（outerShdw），按 <a:effectLst> 要求的顺序 */
function shapeEffects(o: ShapeObject, ctx: SlideContext, opacity: number): string {
  const parts: string[] = [];
  if (o.glow) parts.push(`<a:glow rad="${emu(o.glow.size)}">${color(ctx.resolve(o.glow.color), (0.35 + o.glow.strength * 0.5) * opacity)}</a:glow>`);
  if (o.innerShadow) parts.push(`<a:innerShdw blurRad="${emu(o.innerShadow.blur)}" dist="0" dir="0">${color(ctx.resolve(o.innerShadow.color), o.innerShadow.opacity * opacity)}</a:innerShdw>`);
  const shadow = shadowEffect(o.shadow, ctx, opacity);
  if (shadow) parts.push(shadow.replace(/^<a:effectLst>|<\/a:effectLst>$/g, ''));
  return parts.length ? `<a:effectLst>${parts.join('')}</a:effectLst>` : '';
}

// ---------- 线条 ----------

const capXml = (tag: 'a:headEnd' | 'a:tailEnd', cap: LineCap | undefined) =>
  cap === 'arrow' ? `<${tag} type="triangle" w="med" len="med"/>` : cap === 'dot' ? `<${tag} type="oval" w="med" len="med"/>` : '';

/**
 * 线条：PowerPoint 的线是"框 + 翻转"，从框的左上角画到右下角；终点在起点左边或上边时翻转。
 */
function lineXml(o: LineObject, ctx: SlideContext): Shape {
  const [a, b] = lineEnds(o).map(([x, y]) => pagePoint(ctx.page, x, y));
  const x = Math.min(a[0], b[0]), y = Math.min(a[1], b[1]);
  const cx = Math.abs(b[0] - a[0]), cy = Math.abs(b[1] - a[1]);
  const flip = `${b[0] < a[0] ? ' flipH="1"' : ''}${b[1] < a[1] ? ' flipV="1"' : ''}`;
  const caps = capXml('a:headEnd', o.start) + capXml('a:tailEnd', o.end);
  const xml = `<p:cxnSp><p:nvCxnSpPr>${nonVisual(o, ctx)}<p:cNvCxnSpPr/><p:nvPr/></p:nvCxnSpPr>`
    + `<p:spPr><a:xfrm${flip}><a:off x="${x}" y="${y}"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm>`
    + `<a:prstGeom prst="line"><a:avLst/></a:prstGeom>${lineProps(o.stroke, ctx, o.opacity ?? 1, caps)}</p:spPr></p:cxnSp>`;
  return { xml, bounds: [x, y, x + cx, y + cy] };
}

// ---------- 图片 ----------

/** data URL → 文件内容和扩展名。PowerPoint 认 PNG、JPEG、GIF；其他格式先画成 PNG */
async function imageBytes(src: string): Promise<{ data: Uint8Array; ext: string } | null> {
  const m = /^data:image\/(png|jpe?g|gif);base64,(.*)$/i.exec(src);
  if (m) {
    const bin = atob(m[2]);
    const data = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) data[i] = bin.charCodeAt(i);
    return { data, ext: m[1].toLowerCase() === 'jpg' ? 'jpeg' : m[1].toLowerCase() };
  }
  const img = await loadImage(src);
  if (!img?.naturalWidth) return null;
  const c = document.createElement('canvas');
  c.width = img.naturalWidth;
  c.height = img.naturalHeight;
  c.getContext('2d')!.drawImage(img, 0, 0);
  return { data: await canvasPng(c), ext: 'png' };
}

export async function canvasPng(c: HTMLCanvasElement): Promise<Uint8Array> {
  const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/png'));
  if (!blob) throw new Error('图片没能导出');
  return new Uint8Array(await blob.arrayBuffer());
}

/** <p:pic>：图片放进框里（srcRect 是裁掉的比例，十万分之一） */
export function pictureXml(o: {
  nv: string; rId: string; box: Box; page: PptxPage; geometry: string; opacity?: number; srcRect?: [number, number, number, number]; extra?: string;
}): string {
  const alpha = o.opacity !== undefined && o.opacity < 1 ? `<a:alphaModFix amt="${Math.round(o.opacity * 100000)}"/>` : '';
  const crop = o.srcRect ? `<a:srcRect l="${o.srcRect[0]}" t="${o.srcRect[1]}" r="${o.srcRect[2]}" b="${o.srcRect[3]}"/>` : '<a:srcRect/>';
  return `<p:pic><p:nvPicPr>${o.nv}<p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr>`
    + `<p:blipFill><a:blip r:embed="${o.rId}">${alpha}</a:blip>${crop}<a:stretch><a:fillRect/></a:stretch></p:blipFill>`
    + `<p:spPr>${xfrm(o.box, o.page, o.box.rotation)}${o.geometry}${o.extra ?? ''}</p:spPr></p:pic>`;
}

/** 调过色的图片：把调色结果画进图片文件（PowerPoint 的重新着色和我们的调色算法不同，直接带结果最准） */
async function filteredBytes(o: ImageObject): Promise<{ data: Uint8Array; ext: string } | null> {
  const img = await loadImage(o.src);
  if (!img?.naturalWidth) return null;
  const c = document.createElement('canvas');
  c.width = img.naturalWidth;
  c.height = img.naturalHeight;
  const g = c.getContext('2d')!;
  g.drawImage(img, 0, 0);
  const data = g.getImageData(0, 0, c.width, c.height);
  applyImageFilter(data.data, o.filter);
  g.putImageData(data, 0, 0);
  return { data: await canvasPng(c), ext: 'png' };
}

async function imageXml(o: ImageObject, ctx: SlideContext): Promise<Shape | null> {
  const [file, img] = await Promise.all([o.filter ? filteredBytes(o) : imageBytes(o.src), loadImage(o.src)]);
  if (!file || !img?.naturalWidth) return null;
  const rId = ctx.rels.image(ctx.media.add(file.data, file.ext, o.filter ? undefined : o.src));
  const nat = { w: img.naturalWidth, h: img.naturalHeight };
  let box = boxOf(o, o.h);
  let srcRect: [number, number, number, number] | undefined;
  if (canCrop(o)) {
    const s = cropSource({ w: o.w, h: o.h }, nat, o.crop);
    const k = (v: number, total: number) => Math.round((v / total) * 100000);
    srcRect = [k(s.sx, nat.w), k(s.sy, nat.h), k(nat.w - s.sx - s.sw, nat.w), k(nat.h - s.sy - s.sh, nat.h)];
  } else {
    // 完整放下：图片按原比例缩进框里，居中
    const scale = Math.min(o.w / nat.w, o.h / nat.h);
    box = { ...box, w: nat.w * scale, h: nat.h * scale };
  }
  const opacity = o.opacity ?? 1;
  const geo = o.mask ? geometry(o.mask, box.w, box.h) : roundRectGeometry(box.w, box.h, o.radius);
  const soft = o.feather ? `<a:softEdge rad="${emu(o.feather)}"/>` : '';
  const shadow = shadowEffect(o.shadow, ctx, opacity).replace(/^<a:effectLst>|<\/a:effectLst>$/g, '');
  const extra = (o.stroke ? lineProps(o.stroke, ctx, opacity) : '') + (shadow || soft ? `<a:effectLst>${shadow}${soft}</a:effectLst>` : '');
  return { xml: pictureXml({ nv: nonVisual(o, ctx), rId, box, page: ctx.page, geometry: geo, opacity, srcRect, extra }), bounds: boundsOf(box, ctx.page) };
}

// ---------- 图标 ----------

/** 图标画成透明底的 PNG（和画面上一样：正方形放在框中间，圆头圆角描边） */
async function iconXml(o: IconObject, ctx: SlideContext): Promise<Shape | null> {
  const info = findIcon(o.icon);
  if (!info) return null;
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(o.w * RASTER_PX_PER_UNIT));
  c.height = Math.max(1, Math.round(o.h * RASTER_PX_PER_UNIT));
  const g = c.getContext('2d')!;
  const side = Math.min(c.width, c.height);
  g.translate((c.width - side) / 2, (c.height - side) / 2);
  g.scale(side / ICON_BOX, side / ICON_BOX);
  g.strokeStyle = ctx.resolve(o.color ?? 'accent');
  g.lineWidth = ICON_STROKE * (o.weight ?? 1);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  for (const d of info.paths) g.stroke(new Path2D(d));
  const rId = ctx.rels.image(ctx.media.add(await canvasPng(c), 'png'));
  const box = boxOf(o, o.h);
  return { xml: pictureXml({ nv: nonVisual(o, ctx), rId, box, page: ctx.page, geometry: geometry('rect', o.w, o.h), opacity: o.opacity }), bounds: boundsOf(box, ctx.page) };
}

// ---------- 视频、3D 模型 ----------

/**
 * 视频：放封面图（按框裁切，和画面上一样）。PowerPoint 的嵌入视频需要转码和兼容处理，这一版先导出封面，
 * 导出对话框里会说明。没有封面时跳过。
 */
async function videoXml(o: VideoObject, ctx: SlideContext): Promise<Shape | null> {
  if (!o.poster) return null;
  const [file, img] = await Promise.all([imageBytes(o.poster), loadImage(o.poster)]);
  if (!file || !img?.naturalWidth) return null;
  const nat = { w: img.naturalWidth, h: img.naturalHeight };
  let box = boxOf(o, o.h);
  let srcRect: [number, number, number, number] | undefined;
  if (o.fit === 'contain') {
    const scale = Math.min(o.w / nat.w, o.h / nat.h);
    box = { ...box, w: nat.w * scale, h: nat.h * scale };
  } else {
    const s = cropSource({ w: o.w, h: o.h }, nat);
    const k = (v: number, total: number) => Math.round((v / total) * 100000);
    srcRect = [k(s.sx, nat.w), k(s.sy, nat.h), k(nat.w - s.sx - s.sw, nat.w), k(nat.h - s.sy - s.sh, nat.h)];
  }
  const opacity = o.opacity ?? 1;
  const rId = ctx.rels.image(ctx.media.add(file.data, file.ext, o.poster));
  const extra = shadowEffect(o.shadow, ctx, opacity);
  const geo = roundRectGeometry(box.w, box.h, o.radius);
  return { xml: pictureXml({ nv: nonVisual(o, ctx), rId, box, page: ctx.page, geometry: geo, opacity, srcRect, extra }), bounds: boundsOf(box, ctx.page) };
}

/** 3D 模型：按现在的角度画成透明底的图片 */
async function modelXml(o: ModelObject, ctx: SlideContext): Promise<Shape | null> {
  const canvas = await snapshotObject(o, ctx.style, RASTER_PX_PER_UNIT);
  const rId = ctx.rels.image(ctx.media.add(await canvasPng(canvas), 'png'));
  const box = boxOf(o, o.h);
  return { xml: pictureXml({ nv: nonVisual(o, ctx), rId, box, page: ctx.page, geometry: geometry('rect', o.w, o.h), opacity: o.opacity }), bounds: boundsOf(box, ctx.page) };
}

// ---------- 组合 ----------

/** objectId：整个组合就是一个自由元素（智能图示）时，记下组合的形状 id */
export function groupXml(members: Shape[], ctx: SlideContext, name = '组合', objectId?: string): Shape {
  const b: Shape['bounds'] = [
    Math.min(...members.map((m) => m.bounds[0])), Math.min(...members.map((m) => m.bounds[1])),
    Math.max(...members.map((m) => m.bounds[2])), Math.max(...members.map((m) => m.bounds[3])),
  ];
  const off = `<a:off x="${b[0]}" y="${b[1]}"/><a:ext cx="${Math.max(1, b[2] - b[0])}" cy="${Math.max(1, b[3] - b[1])}"/>`;
  const child = `<a:chOff x="${b[0]}" y="${b[1]}"/><a:chExt cx="${Math.max(1, b[2] - b[0])}" cy="${Math.max(1, b[3] - b[1])}"/>`;
  const id = ctx.nextId();
  if (objectId) ctx.shapeIds.set(objectId, id);
  const xml = `<p:grpSp><p:nvGrpSpPr><p:cNvPr id="${id}" name="${esc(name)}"/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>`
    + `<p:grpSpPr><a:xfrm>${off}${child}</a:xfrm></p:grpSpPr>${members.map((m) => m.xml).join('')}</p:grpSp>`;
  return { xml, bounds: b };
}
