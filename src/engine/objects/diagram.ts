import * as THREE from 'three';
import type { DiagramObject } from '../../core/model/types';
import {
  DIAGRAM_DETAIL_SCALE, DIAGRAM_TEXT_SIZE, OBJECT_ENTER_AT, diagramFills, diagramStepProgress, layoutDiagram, readableOn, shownItems, tint,
  type DiagramGeometry, type DiagramLink, type DiagramNode, type DiagramRect,
} from '../../core/objects';
import { resolveMotion } from '../../core/motion/motion';
import { fontStack } from '../../core/fonts/catalog';
import { ensureFonts } from '../fonts';
import { roundRect } from '../kit/canvas';
import { wrapText } from '../kit/text';
import type { LookStyle } from '../look';
import { makeSheet, sheetMesh, type Sheet } from './paint';
import type { BuiltObject } from './build';

/**
 * 智能图示画成一张贴图。图形的位置由 core/objects/diagram.ts 算，这里只管上色、排字和画。
 *
 * 入场时逐项出现：每一批（一个步骤、一层……）依次淡入并略微放大到位，连接线跟着它指向的那一项出现。
 * 进度只取决于时间，进度变了就重画贴图，和图表"长出来"的做法一样。
 */

const easeOut = (x: number) => 1 - (1 - x) ** 3;
/** 文字放不下时最多缩到原来的这么多 */
const SHRINK_MIN = 0.6;
/** 正在出现的一项从这么大放大到原大 */
const REVEAL_SCALE = 0.9;

interface Paint {
  fills: string[];
  /** 半透明图形（韦恩图）上的字、连接线的颜色 */
  ink: string;
  line: string;
  font: { family: string; weight: number; bold: number };
  /** 标题字高（像素） */
  S: number;
}

export async function buildDiagram(o: DiagramObject, style: LookStyle): Promise<BuiltObject> {
  const text = o.items.map((it) => it.text + (it.detail ?? '')).join('');
  await ensureFonts([{ def: style.bodyFont, weight: style.bodyWeight }, { def: style.bodyFont, weight: 700 }], text);

  const geo = layoutDiagram(o);
  const sheet = makeSheet(o.w, o.h, 0.04);
  const mesh = sheetMesh(sheet, o.opacity ?? 1);
  const texture = (mesh.material as THREE.MeshBasicMaterial).map!;
  const ink = style.color('body');
  const background = style.color('background');
  const paint: Paint = {
    fills: diagramFills(o, style.css('accent'), style.tone === 'dark' ? background : '#ffffff'),
    ink,
    line: tint(ink, 0.55, background),
    font: { family: fontStack(style.bodyFont), weight: style.bodyWeight, bold: 700 },
    S: (o.textSize ?? DIAGRAM_TEXT_SIZE) * sheet.px,
  };

  const start = o.motion ? resolveMotion(o.motion, OBJECT_ENTER_AT).delay : OBJECT_ENTER_AT;
  // 每一批的出现进度；全部到位（1）就是静止的样子
  let shown: number[] = new Array(geo.steps).fill(1);
  const draw = (progress: number[]) => {
    const { g } = sheet;
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, sheet.canvas.width, sheet.canvas.height);
    g.restore();
    drawDiagram(sheet, o, geo, paint, progress);
    texture.needsUpdate = true;
  };
  draw(shown);

  const animate = (t: number) => {
    const next = shown.map((_, s) => easeOut(diagramStepProgress(t, start, s)));
    if (next.every((v, i) => Math.abs(v - shown[i]) < 1e-4)) return;
    shown = next;
    draw(next);
  };

  const group = new THREE.Group();
  group.add(mesh);
  return { object: group, w: o.w, h: o.h, animate };
}

function drawDiagram(sheet: Sheet, o: DiagramObject, geo: DiagramGeometry, p: Paint, progress: number[]) {
  const { g, px } = sheet;
  const items = shownItems(o);
  g.lineJoin = 'round';
  g.lineCap = 'round';
  // 先画连接线，图形压在线的两头上面
  for (const link of geo.links) {
    const k = progress[link.step] ?? 1;
    if (k <= 0) continue;
    g.save();
    g.globalAlpha = k;
    drawLink(g, link, px, p);
    g.restore();
  }
  for (const node of geo.nodes) {
    const k = progress[node.step] ?? 1;
    if (k <= 0) continue;
    const item = items[node.index];
    const fill = p.fills[node.index] ?? p.fills[0];
    g.save();
    g.globalAlpha = k;
    // 以图形中心为原点放大到位
    const cx = (node.box.x + node.box.w / 2) * px, cy = (node.box.y + node.box.h / 2) * px;
    const s = REVEAL_SCALE + (1 - REVEAL_SCALE) * k;
    g.translate(cx, cy);
    g.scale(s, s);
    g.translate(-cx, -cy);
    drawNode(g, node, px, fill);
    const color = node.translucent ? p.ink : readableOn(fill);
    drawLabel(g, node.text, px, item?.text ?? '', item?.detail, color, p);
    g.restore();
  }
}

function drawNode(g: CanvasRenderingContext2D, node: DiagramNode, px: number, fill: string) {
  const b = node.box;
  g.beginPath();
  switch (node.shape) {
    case 'rect':
      roundRect(g, b.x * px, b.y * px, b.w * px, b.h * px, (node.radius ?? 0) * px);
      break;
    case 'circle':
      g.arc((b.x + b.w / 2) * px, (b.y + b.h / 2) * px, (b.w / 2) * px, 0, Math.PI * 2);
      break;
    case 'poly':
      (node.points ?? []).forEach(([x, y], i) => (i ? g.lineTo(x * px, y * px) : g.moveTo(x * px, y * px)));
      g.closePath();
      break;
  }
  g.fillStyle = fill;
  if (node.translucent) {
    // 韦恩图：半透明叠在一起，交叠处颜色混合，再描一圈实线边
    g.globalAlpha *= 0.42;
    g.fill();
    g.globalAlpha /= 0.42;
    g.strokeStyle = fill;
    g.lineWidth = Math.max(1, px * 0.025);
    g.stroke();
  } else g.fill();
}

function drawLink(g: CanvasRenderingContext2D, link: DiagramLink, px: number, p: Paint) {
  const width = Math.max(1.5, p.S * 0.1);
  g.strokeStyle = p.line;
  g.fillStyle = p.line;
  g.lineWidth = width;
  const head = width * 4.2;
  g.beginPath();
  if (link.kind === 'line') {
    const pts = link.points.map(([x, y]) => [x * px, y * px] as const);
    // 带箭头时线收短一点，箭头尖正好在终点
    const [ex, ey] = pts[pts.length - 1];
    const [bx, by] = pts[pts.length - 2];
    const len = Math.hypot(ex - bx, ey - by) || 1;
    const ux = (ex - bx) / len, uy = (ey - by) / len;
    pts.forEach(([x, y], i) => {
      const last = i === pts.length - 1 && link.arrow;
      const lx = last ? x - ux * head * 0.6 : x, ly = last ? y - uy * head * 0.6 : y;
      if (i) g.lineTo(lx, ly); else g.moveTo(lx, ly);
    });
    g.stroke();
    if (link.arrow) arrowHead(g, ex, ey, Math.atan2(uy, ux), head);
  } else {
    const [cx, cy] = link.center;
    const r = link.r * px;
    const back = link.arrow ? (head * 0.6) / r : 0;
    g.arc(cx * px, cy * px, r, link.from, link.to - back);
    g.stroke();
    if (link.arrow) {
      const ex = cx * px + r * Math.cos(link.to), ey = cy * px + r * Math.sin(link.to);
      arrowHead(g, ex, ey, link.to + Math.PI / 2, head);
    }
  }
}

/** 实心三角箭头，尖在 (x, y)，朝 angle 方向 */
function arrowHead(g: CanvasRenderingContext2D, x: number, y: number, angle: number, size: number) {
  g.beginPath();
  g.moveTo(x, y);
  g.lineTo(x - size * Math.cos(angle - 0.45), y - size * Math.sin(angle - 0.45));
  g.lineTo(x - size * Math.cos(angle + 0.45), y - size * Math.sin(angle + 0.45));
  g.closePath();
  g.fill();
}

/**
 * 在区域里居中排标题和说明：自动换行；放不下时整体缩小字号（最多缩到 SHRINK_MIN），还放不下就截掉末尾的行。
 */
function drawLabel(g: CanvasRenderingContext2D, area: DiagramRect, px: number, title: string, detail: string | undefined, color: string, p: Paint) {
  const W = area.w * px, H = area.h * px;
  const lineH = 1.3;
  const layout = (k: number) => {
    const S = p.S * k, D = S * DIAGRAM_DETAIL_SCALE;
    g.font = `${p.font.bold} ${S}px ${p.font.family}`;
    const tl = title.trim() ? wrapText(g, title.trim(), W) : [];
    g.font = `${p.font.weight} ${D}px ${p.font.family}`;
    const dl = detail?.trim() ? wrapText(g, detail.trim(), W) : [];
    const gap = tl.length && dl.length ? S * 0.25 : 0;
    const height = tl.length * S * lineH + gap + dl.length * D * lineH;
    return { S, D, tl, dl, gap, height };
  };
  let k = 1;
  let L = layout(k);
  while (L.height > H && k > SHRINK_MIN) {
    k = Math.max(SHRINK_MIN, k - 0.08);
    L = layout(k);
  }
  // 还放不下：从说明的末尾开始去掉行
  while (L.height > H && (L.dl.length || L.tl.length > 1)) {
    if (L.dl.length) L.dl.pop(); else L.tl.pop();
    L.gap = L.tl.length && L.dl.length ? L.S * 0.25 : 0;
    L.height = L.tl.length * L.S * lineH + L.gap + L.dl.length * L.D * lineH;
  }
  const cx = (area.x + area.w / 2) * px;
  let y = (area.y + area.h / 2) * px - L.height / 2;
  g.fillStyle = color;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `${p.font.bold} ${L.S}px ${p.font.family}`;
  for (const line of L.tl) {
    g.fillText(line, cx, y + (L.S * lineH) / 2);
    y += L.S * lineH;
  }
  y += L.gap;
  g.font = `${p.font.weight} ${L.D}px ${p.font.family}`;
  g.globalAlpha *= 0.82;
  for (const line of L.dl) {
    g.fillText(line, cx, y + (L.D * lineH) / 2);
    y += L.D * lineH;
  }
}
