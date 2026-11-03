import type { DiagramObject, RichText } from '../../../core/model/types';
import {
  DIAGRAM_DETAIL_SCALE, DIAGRAM_TEXT_SIZE, diagramFills, layoutDiagram, readableOn, shownItems, tint,
  type DiagramLink, type DiagramRect,
} from '../../../core/objects';
import { toWorld, type Box } from '../../../core/objects/geometry';
import { resolveTextStyle, type ResolvedTextStyle } from '../../../core/objects/text';
import { layoutRich, loadRichFonts } from '../../../engine/objects/text';
import type { SlideContext } from './context';
import { customGeometry, geometry, textInset, type Inset } from './geometry';
import { boundsOf, groupXml, nonVisual, type Shape } from './objects';
import { textBody } from './text';
import { emu, solidFill, xfrm } from './xml';

/**
 * 智能图示 → PowerPoint 的一组形状：每一项是一个带字的形状（圆角矩形、圆、箭头、梯形……），
 * 连接线是线条（带箭头），整组放进一个组合。几何和画面上用的是同一份（core/objects/diagram.ts 的 layoutDiagram），
 * 所以位置、比例一样；在 PowerPoint 里可以单独改每一项的字和颜色。
 */

/** 放不下时字最多缩到原来的这么多（和画面一致） */
const SHRINK_MIN = 0.6;
const LINE_HEIGHT = 1.3;

/** 元素里的一块区域（左上角原点、y 向下）→ 舞台上的框（中心、y 向上），跟着元素旋转 */
function placed(o: DiagramObject, r: DiagramRect): Box {
  const [x, y] = toWorld({ x: o.x, y: o.y, w: o.w, h: o.h, rotation: o.rotation ?? 0 }, [r.x + r.w / 2 - o.w / 2, o.h / 2 - (r.y + r.h / 2)]);
  return { x, y, w: r.w, h: r.h, rotation: o.rotation ?? 0 };
}

/** 一项的文字：标题加粗一段，说明小一号一段；放不下时整体缩小，和画面上的规则一样 */
async function label(title: string, detail: string | undefined, area: DiagramRect, size: number, color: string, ctx: SlideContext) {
  const make = (k: number): RichText => {
    const out: RichText = [];
    if (title.trim()) out.push({ runs: [{ text: title.trim(), bold: true, size: size * k, color }] });
    if (detail?.trim()) out.push({ runs: [{ text: detail.trim(), size: size * k * DIAGRAM_DETAIL_SCALE, color }] });
    return out;
  };
  const base: ResolvedTextStyle = { ...resolveTextStyle({ size, align: 'center', lineHeight: LINE_HEIGHT }, 'shape'), color };
  let k = 1;
  let rt = make(k);
  await loadRichFonts(rt, base, ctx.style);
  while (k > SHRINK_MIN && layoutRich(rt, base, area.w, ctx.style).height > area.h) {
    k = Math.max(SHRINK_MIN, k - 0.08);
    rt = make(k);
  }
  return { rt, base: { ...base, size: size * k } };
}

export async function diagramXml(o: DiagramObject, ctx: SlideContext): Promise<Shape> {
  const geo = layoutDiagram(o);
  const items = shownItems(o);
  const opacity = o.opacity ?? 1;
  const background = ctx.resolve('background');
  const ink = ctx.resolve('body');
  const fills = diagramFills(o, ctx.resolve('accent'), ctx.style.tone === 'dark' ? background : '#ffffff');
  const lineColor = tint(ink, 0.55, background);
  const size = o.textSize ?? DIAGRAM_TEXT_SIZE;
  const shapes: Shape[] = [];

  // 先放连接线，形状压在线的两头上面（和画面一致）
  for (const link of geo.links) shapes.push(linkXml(o, link, lineColor, size, opacity, ctx));

  for (const node of geo.nodes) {
    const item = items[node.index];
    const fill = fills[node.index] ?? fills[0];
    const box = placed(o, node.box);
    const shape = node.shape === 'circle' ? 'ellipse' : node.shape === 'poly' ? '' : 'round-rect';
    const geom = shape ? geometry(shape, box.w, box.h, node.radius ?? 0) : customGeometry(polyPath(node.points ?? [], node.box), box.w, box.h);
    const translucent = !!node.translucent;
    const textColor = translucent ? ink : readableOn(fill);
    const { rt, base } = await label(item?.text ?? '', item?.detail, node.text, size, textColor, ctx);
    const t = node.text, b = node.box;
    const wanted = [t.x - b.x, t.y - b.y, b.x + b.w - (t.x + t.w), b.y + b.h - (t.y + t.h)].map((v) => Math.max(0, v)) as Inset;
    const inset = shape ? textInset(shape, box.w, box.h, wanted, node.radius ?? 0) : wanted;
    const shapeFill = solidFill(fill, (translucent ? 0.42 : 1) * opacity);
    const line = translucent ? `<a:ln w="${emu(0.025)}">${solidFill(fill, opacity)}</a:ln>` : '<a:ln><a:noFill/></a:ln>';
    const name = item?.text?.trim() || `第 ${node.index + 1} 项`;
    const xml = `<p:sp><p:nvSpPr>${nonVisual({ name }, ctx)}<p:cNvSpPr/><p:nvPr/></p:nvSpPr>`
      + `<p:spPr>${xfrm(box, ctx.page, box.rotation)}${geom}${shapeFill}${line}</p:spPr>`
      + `${textBody(rt, base, { ...ctx, opacity }, { anchor: 'ctr', inset })}</p:sp>`;
    shapes.push({ xml, bounds: boundsOf(box, ctx.page) });
  }
  if (!shapes.length) return { xml: '', bounds: boundsOf({ x: o.x, y: o.y, w: o.w, h: o.h, rotation: 0 }, ctx.page) };
  return groupXml(shapes, ctx, o.name ?? '智能图示', o.id);
}

/** 多边形顶点（元素坐标）→ 相对自己外接框的 SVG 路径 */
function polyPath(points: readonly [number, number][], box: DiagramRect): string {
  return points.map(([x, y], i) => `${i ? 'L' : 'M'}${x - box.x} ${y - box.y}`).join('') + 'Z';
}

/** 连接线：折线或圆弧，画成不填充的自定义形状，终点带箭头 */
function linkXml(o: DiagramObject, link: DiagramLink, color: string, size: number, opacity: number, ctx: SlideContext): Shape {
  let pts: [number, number][];
  let d: (ox: number, oy: number) => string;
  if (link.kind === 'line') {
    pts = link.points;
    d = (ox, oy) => link.points.map(([x, y], i) => `${i ? 'L' : 'M'}${x - ox} ${y - oy}`).join('');
  } else {
    const [cx, cy] = link.center;
    const at = (a: number): [number, number] => [cx + link.r * Math.cos(a), cy + link.r * Math.sin(a)];
    const sweep = link.to - link.from;
    // 外接框取圆弧上的点（足够密），再按框画路径
    pts = Array.from({ length: 17 }, (_, i) => at(link.from + (sweep * i) / 16));
    d = (ox, oy) => {
      const [sx, sy] = at(link.from), [ex, ey] = at(link.to);
      return `M${sx - ox} ${sy - oy}A${link.r} ${link.r} 0 ${Math.abs(sweep) > Math.PI ? 1 : 0} ${sweep > 0 ? 1 : 0} ${ex - ox} ${ey - oy}`;
    };
  }
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  // 水平、竖直的线外接框是扁的，留一点厚度
  const pad = 0.001;
  const rect: DiagramRect = { x: Math.min(...xs) - pad, y: Math.min(...ys) - pad, w: Math.max(...xs) - Math.min(...xs) + pad * 2, h: Math.max(...ys) - Math.min(...ys) + pad * 2 };
  const box = placed(o, rect);
  const width = Math.max(0.01, size * 0.1);
  const tail = link.arrow ? '<a:tailEnd type="triangle" w="med" len="med"/>' : '';
  const xml = `<p:sp><p:nvSpPr>${nonVisual({ name: '连接线' }, ctx)}<p:cNvSpPr/><p:nvPr/></p:nvSpPr>`
    + `<p:spPr>${xfrm(box, ctx.page, box.rotation)}${customGeometry([{ d: d(rect.x, rect.y), fill: false }], rect.w, rect.h)}<a:noFill/>`
    + `<a:ln w="${emu(width)}" cap="rnd">${solidFill(color, opacity)}<a:round/>${tail}</a:ln></p:spPr></p:sp>`;
  return { xml, bounds: boundsOf(box, ctx.page) };
}
