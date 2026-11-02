import { defaultRadius, shapePath } from '../../../core/objects/shapes';
import { EMU_PER_UNIT, emu } from './xml';

/**
 * 形状的几何：PowerPoint 自带、长得一样的形状用预设（用户在 PowerPoint 里还能换形状、拖调节点），
 * 其他的把我们自己的路径（core/objects/shapes.ts 的 shapePath，SVG 路径）原样转成自定义几何，
 * 所以五角星、箭头、心形、对话框的比例和画面上完全一样。
 */

/** 预设形状：舞台形状 id → PowerPoint 预设名和调节值 */
function preset(shape: string, w: number, h: number, radius?: number): { prst: string; adj?: Record<string, number> } | null {
  const short = Math.max(1e-6, Math.min(w, h));
  switch (shape) {
    case 'rect': return { prst: 'rect' };
    case 'round-rect': {
      const r = radius ?? defaultRadius(w, h);
      return { prst: 'roundRect', adj: { adj: Math.round(Math.min(50000, (r / short) * 100000)) } };
    }
    case 'ellipse': return { prst: 'ellipse' };
    case 'triangle': return { prst: 'triangle' };
    case 'right-triangle': return { prst: 'rtTriangle' };
    case 'diamond': return { prst: 'diamond' };
    // 圆环：内圈半径是外圈的 0.6，环宽 = 短边的 20%
    case 'ring': return { prst: 'donut', adj: { adj: 20000 } };
    default: return null;
  }
}

/** <a:prstGeom> 或 <a:custGeom>：形状、图片蒙版共用 */
export function geometry(shape: string, w: number, h: number, radius?: number): string {
  const p = preset(shape, w, h, radius);
  if (p) {
    const av = Object.entries(p.adj ?? {}).map(([k, v]) => `<a:gd name="${k}" fmla="val ${v}"/>`).join('');
    return `<a:prstGeom prst="${p.prst}"><a:avLst>${av}</a:avLst></a:prstGeom>`;
  }
  return customGeometry(shapePath(shape, w, h, radius), w, h);
}

/**
 * 预设形状自带的文字区域：四边各往里缩多少（舞台单位），按 PowerPoint 预设形状定义里的 <a:rect> 算。
 * 自定义几何的文字区域是整个框（customGeometry 写的是 l t r b），所以是 0。
 */
function presetTextInset(shape: string, w: number, h: number, radius?: number): Inset {
  if (!preset(shape, w, h, radius)) return [0, 0, 0, 0];
  switch (shape) {
    case 'round-rect': {
      const r = Math.min(radius ?? defaultRadius(w, h), Math.min(w, h) / 2) * (1 - Math.SQRT1_2);
      return [r, r, r, r];
    }
    case 'ellipse':
    case 'ring': {
      const k = (1 - Math.SQRT1_2) / 2;
      return [w * k, h * k, w * k, h * k];
    }
    case 'triangle': return [w / 4, h / 2, w / 4, 0];
    case 'right-triangle': return [0, (h * 7) / 12, (w * 5) / 12, 0];
    case 'diamond': return [w / 4, h / 4, w / 4, h / 4];
    default: return [0, 0, 0, 0];
  }
}

/** 文字四边的边距：左、上、右、下（舞台单位） */
export type Inset = [number, number, number, number];

/**
 * 想要的文字边距（相对形状框）→ 写进 bodyPr 的边距。PowerPoint 先按预设形状自带的文字区域收一圈，
 * 再加 bodyPr 的边距，所以要把自带的那部分减掉，否则圆形、菱形里的字会被挤得过早换行。
 */
export function textInset(shape: string, w: number, h: number, wanted: Inset, radius?: number): Inset {
  const own = presetTextInset(shape, w, h, radius);
  return wanted.map((v, i) => Math.max(0, v - own[i])) as Inset;
}

/** 圆角矩形（图片的圆角）或矩形 */
export function roundRectGeometry(w: number, h: number, radius?: number): string {
  return radius && radius > 0 ? geometry('round-rect', w, h, radius) : geometry('rect', w, h);
}

// ---------- SVG 路径 → DrawingML 路径 ----------

type Cmd = { op: 'M' | 'L'; p: [number, number] } | { op: 'C'; p: [number, number][] } | { op: 'Z' };

/** 解析 SVG 路径（M L H V C A Z，绝对坐标，shapePath 只产出这些），弧线换成三次贝塞尔 */
export function parseSvgPath(d: string): Cmd[] {
  if (/[mlhvca]/.test(d.replace(/\de[-+]?\d/gi, ''))) throw new Error(`只支持绝对坐标的路径：${d}`);
  const tokens = d.match(/[MLHVCAZmlhvcaz]|-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/g) ?? [];
  const out: Cmd[] = [];
  let i = 0;
  let cmd = '';
  let cur: [number, number] = [0, 0];
  let start: [number, number] = [0, 0];
  const num = () => Number(tokens[i++]);
  while (i < tokens.length) {
    if (/[a-z]/i.test(tokens[i])) cmd = tokens[i++].toUpperCase();
    switch (cmd) {
      case 'M':
        cur = [num(), num()];
        start = cur;
        out.push({ op: 'M', p: cur });
        cmd = 'L'; // M 后面接着的坐标对是直线
        break;
      case 'L': cur = [num(), num()]; out.push({ op: 'L', p: cur }); break;
      case 'H': cur = [num(), cur[1]]; out.push({ op: 'L', p: cur }); break;
      case 'V': cur = [cur[0], num()]; out.push({ op: 'L', p: cur }); break;
      case 'C': {
        const pts: [number, number][] = [[num(), num()], [num(), num()], [num(), num()]];
        cur = pts[2];
        out.push({ op: 'C', p: pts });
        break;
      }
      case 'A': {
        const rx = num(), ry = num(), rot = num(), large = num(), sweep = num();
        const to: [number, number] = [num(), num()];
        for (const c of arcToCubics(cur, to, rx, ry, rot, !!large, !!sweep)) out.push({ op: 'C', p: c });
        cur = to;
        break;
      }
      case 'Z':
        out.push({ op: 'Z' });
        cur = start;
        break;
      default:
        i++; // 不认识的记号跳过
    }
  }
  return out;
}

/** SVG 的椭圆弧（端点参数）→ 若干段三次贝塞尔（每段不超过 90°） */
export function arcToCubics(p0: [number, number], p1: [number, number], rxIn: number, ryIn: number, rotDeg: number, large: boolean, sweep: boolean): [number, number][][] {
  let rx = Math.abs(rxIn), ry = Math.abs(ryIn);
  if (!rx || !ry || (p0[0] === p1[0] && p0[1] === p1[1])) return [[p0, p1, p1]];
  const phi = (rotDeg * Math.PI) / 180;
  const cos = Math.cos(phi), sin = Math.sin(phi);
  const dx = (p0[0] - p1[0]) / 2, dy = (p0[1] - p1[1]) / 2;
  const x1 = cos * dx + sin * dy, y1 = -sin * dx + cos * dy;
  const lambda = (x1 * x1) / (rx * rx) + (y1 * y1) / (ry * ry);
  if (lambda > 1) { rx *= Math.sqrt(lambda); ry *= Math.sqrt(lambda); }
  const num = rx * rx * ry * ry - rx * rx * y1 * y1 - ry * ry * x1 * x1;
  const den = rx * rx * y1 * y1 + ry * ry * x1 * x1;
  const k = (large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, num / den));
  const cx1 = (k * rx * y1) / ry, cy1 = (-k * ry * x1) / rx;
  const cx = cos * cx1 - sin * cy1 + (p0[0] + p1[0]) / 2;
  const cy = sin * cx1 + cos * cy1 + (p0[1] + p1[1]) / 2;
  /** 向量 u 转到向量 v 的有向角 */
  const ang = (ux: number, uy: number, vx: number, vy: number) => Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
  const t0 = ang(1, 0, (x1 - cx1) / rx, (y1 - cy1) / ry);
  let dt = ang((x1 - cx1) / rx, (y1 - cy1) / ry, (-x1 - cx1) / rx, (-y1 - cy1) / ry);
  if (!sweep && dt > 0) dt -= 2 * Math.PI;
  if (sweep && dt < 0) dt += 2 * Math.PI;
  const n = Math.max(1, Math.ceil(Math.abs(dt) / (Math.PI / 2) - 1e-9));
  const step = dt / n;
  const alpha = (4 / 3) * Math.tan(step / 4);
  const point = (t: number): [number, number] => {
    const ex = rx * Math.cos(t), ey = ry * Math.sin(t);
    return [cx + cos * ex - sin * ey, cy + sin * ex + cos * ey];
  };
  const deriv = (t: number): [number, number] => {
    const ex = -rx * Math.sin(t), ey = ry * Math.cos(t);
    return [cos * ex - sin * ey, sin * ex + cos * ey];
  };
  const out: [number, number][][] = [];
  for (let s = 0; s < n; s++) {
    const a = t0 + s * step, b = a + step;
    const pa = point(a), pb = s === n - 1 ? p1 : point(b);
    const da = deriv(a), db = deriv(b);
    out.push([[pa[0] + alpha * da[0], pa[1] + alpha * da[1]], [pb[0] - alpha * db[0], pb[1] - alpha * db[1]], pb]);
  }
  return out;
}

const pt = ([x, y]: [number, number]) => `<a:pt x="${Math.round(x * EMU_PER_UNIT)}" y="${Math.round(y * EMU_PER_UNIT)}"/>`;

/** 一条或几条 SVG 子路径 → <a:path> 的内容（坐标单位：舞台单位，左上角原点、y 向下） */
export function pathCommands(cmds: Cmd[]): string {
  return cmds.map((c) => {
    switch (c.op) {
      case 'M': return `<a:moveTo>${pt(c.p)}</a:moveTo>`;
      case 'L': return `<a:lnTo>${pt(c.p)}</a:lnTo>`;
      case 'C': return `<a:cubicBezTo>${c.p.map(pt).join('')}</a:cubicBezTo>`;
      default: return '<a:close/>';
    }
  }).join('');
}

/**
 * 自定义几何：paths 是若干条路径（各自可以有好几段子路径），坐标是框内的舞台单位。
 * stroke false 的路径只填充不描边，fill false 的只描边（例如图示里的连接线）。
 */
export function customGeometry(d: string | { d: string; fill?: boolean; stroke?: boolean }[], w: number, h: number): string {
  const list = typeof d === 'string' ? [{ d }] : d;
  const W = Math.max(1, emu(w)), H = Math.max(1, emu(h));
  const paths = list.map((p) => {
    const attrs = `${p.fill === false ? ' fill="none"' : ''}${p.stroke === false ? ' stroke="0"' : ''}`;
    return `<a:path w="${W}" h="${H}"${attrs}>${pathCommands(parseSvgPath(p.d))}</a:path>`;
  }).join('');
  return `<a:custGeom><a:avLst/><a:gdLst/><a:ahLst/><a:cxnLst/><a:rect l="l" t="t" r="r" b="b"/><a:pathLst>${paths}</a:pathLst></a:custGeom>`;
}
