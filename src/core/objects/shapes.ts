/**
 * 形状目录和几何（纯数据 + 纯函数）。每种形状给出一条 SVG 路径（`d` 字符串），
 * 渲染端用 Path2D 画进贴图，界面的形状菜单直接画成 <path>，两边是同一份几何。
 *
 * 坐标：形状框左上角为原点，x 向右、y 向下，框大小 w × h（单位随调用方，引擎用像素，界面用 0～24）。
 */

export interface ShapeInfo {
  id: string;
  label: string;
  /** 'evenodd'：路径里的内圈是镂空（圆环） */
  fillRule?: 'evenodd';
  /** 有圆角可调 */
  rounded?: boolean;
}

export const SHAPES: readonly ShapeInfo[] = [
  { id: 'rect', label: '矩形' },
  { id: 'round-rect', label: '圆角矩形', rounded: true },
  { id: 'ellipse', label: '圆形' },
  { id: 'triangle', label: '三角形' },
  { id: 'right-triangle', label: '直角三角形' },
  { id: 'diamond', label: '菱形' },
  { id: 'pentagon', label: '五边形' },
  { id: 'hexagon', label: '六边形' },
  { id: 'octagon', label: '八边形' },
  { id: 'parallelogram', label: '平行四边形' },
  { id: 'trapezoid', label: '梯形' },
  { id: 'star', label: '五角星' },
  { id: 'star-4', label: '四角星' },
  { id: 'arrow-right', label: '箭头' },
  { id: 'arrow-double', label: '双向箭头' },
  { id: 'chevron', label: '燕尾形' },
  { id: 'plus', label: '十字' },
  { id: 'heart', label: '心形' },
  { id: 'bubble', label: '对话框' },
  { id: 'ring', label: '圆环', fillRule: 'evenodd' },
];

export const findShape = (id: unknown) => SHAPES.find((s) => s.id === id);

const n = (v: number) => String(Math.round(v * 1000) / 1000);
const pt = (x: number, y: number) => `${n(x)} ${n(y)}`;

/** 闭合多边形；points 是 0～1 的比例坐标 */
function polygon(points: [number, number][], w: number, h: number): string {
  return points.map(([x, y], i) => `${i ? 'L' : 'M'}${pt(x * w, y * h)}`).join('') + 'Z';
}

/** 正 n 边形（或星形：inner 是内圈半径比例），顶点朝上，铺满框 */
function regular(count: number, w: number, h: number, inner?: number): string {
  const steps = inner === undefined ? count : count * 2;
  const raw: [number, number][] = [];
  for (let i = 0; i < steps; i++) {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / steps;
    const r = inner !== undefined && i % 2 ? inner : 1;
    raw.push([Math.cos(a) * r, Math.sin(a) * r]);
  }
  // 按实际外接框拉伸到 0～1，保证形状正好填满选择框
  const xs = raw.map((p) => p[0]), ys = raw.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  return polygon(raw.map(([x, y]) => [(x - x0) / (x1 - x0), (y - y0) / (y1 - y0)]), w, h);
}

function ellipse(cx: number, cy: number, rx: number, ry: number): string {
  return `M${pt(cx - rx, cy)}A${n(rx)} ${n(ry)} 0 1 0 ${pt(cx + rx, cy)}A${n(rx)} ${n(ry)} 0 1 0 ${pt(cx - rx, cy)}Z`;
}

function roundRect(w: number, h: number, r: number): string {
  const k = Math.max(0, Math.min(r, w / 2, h / 2));
  if (k === 0) return polygon([[0, 0], [1, 0], [1, 1], [0, 1]], w, h);
  return `M${pt(k, 0)}H${n(w - k)}A${n(k)} ${n(k)} 0 0 1 ${pt(w, k)}V${n(h - k)}A${n(k)} ${n(k)} 0 0 1 ${pt(w - k, h)}`
    + `H${n(k)}A${n(k)} ${n(k)} 0 0 1 ${pt(0, h - k)}V${n(k)}A${n(k)} ${n(k)} 0 0 1 ${pt(k, 0)}Z`;
}

/** 圆角矩形缺省的圆角：短边的 18% */
export const defaultRadius = (w: number, h: number) => Math.min(w, h) * 0.18;

/**
 * 形状的路径。radius 只对圆角矩形有效（和 w、h 同单位，缺省见 defaultRadius）。
 * 不认识的形状画成矩形。
 */
export function shapePath(shape: string, w: number, h: number, radius?: number): string {
  switch (shape) {
    case 'round-rect': return roundRect(w, h, radius ?? defaultRadius(w, h));
    case 'ellipse': return ellipse(w / 2, h / 2, w / 2, h / 2);
    case 'triangle': return polygon([[0.5, 0], [1, 1], [0, 1]], w, h);
    case 'right-triangle': return polygon([[0, 0], [1, 1], [0, 1]], w, h);
    case 'diamond': return polygon([[0.5, 0], [1, 0.5], [0.5, 1], [0, 0.5]], w, h);
    case 'pentagon': return regular(5, w, h);
    case 'hexagon': return polygon([[0.25, 0], [0.75, 0], [1, 0.5], [0.75, 1], [0.25, 1], [0, 0.5]], w, h);
    case 'octagon': return polygon([[0.29, 0], [0.71, 0], [1, 0.29], [1, 0.71], [0.71, 1], [0.29, 1], [0, 0.71], [0, 0.29]], w, h);
    case 'parallelogram': return polygon([[0.22, 0], [1, 0], [0.78, 1], [0, 1]], w, h);
    case 'trapezoid': return polygon([[0.2, 0], [0.8, 0], [1, 1], [0, 1]], w, h);
    case 'star': return regular(5, w, h, 0.42);
    case 'star-4': return regular(4, w, h, 0.38);
    case 'arrow-right': return polygon([[0, 0.28], [0.6, 0.28], [0.6, 0], [1, 0.5], [0.6, 1], [0.6, 0.72], [0, 0.72]], w, h);
    case 'arrow-double': return polygon([[0, 0.5], [0.28, 0], [0.28, 0.28], [0.72, 0.28], [0.72, 0], [1, 0.5], [0.72, 1], [0.72, 0.72], [0.28, 0.72], [0.28, 1]], w, h);
    case 'chevron': return polygon([[0, 0], [0.72, 0], [1, 0.5], [0.72, 1], [0, 1], [0.28, 0.5]], w, h);
    case 'plus': return polygon([[0.33, 0], [0.67, 0], [0.67, 0.33], [1, 0.33], [1, 0.67], [0.67, 0.67], [0.67, 1], [0.33, 1], [0.33, 0.67], [0, 0.67], [0, 0.33], [0.33, 0.33]], w, h);
    case 'heart':
      return `M${pt(w * 0.5, h * 0.26)}C${pt(w * 0.5, h * 0.1)} ${pt(w * 0.36, 0)} ${pt(w * 0.24, 0)}C${pt(w * 0.1, 0)} ${pt(0, h * 0.12)} ${pt(0, h * 0.3)}`
        + `C${pt(0, h * 0.58)} ${pt(w * 0.3, h * 0.76)} ${pt(w * 0.5, h)}C${pt(w * 0.7, h * 0.76)} ${pt(w, h * 0.58)} ${pt(w, h * 0.3)}`
        + `C${pt(w, h * 0.12)} ${pt(w * 0.9, 0)} ${pt(w * 0.76, 0)}C${pt(w * 0.64, 0)} ${pt(w * 0.5, h * 0.1)} ${pt(w * 0.5, h * 0.26)}Z`;
    case 'bubble': {
      const body = h * 0.78, r = Math.min(w, body) * 0.16;
      return `M${pt(r, 0)}H${n(w - r)}A${n(r)} ${n(r)} 0 0 1 ${pt(w, r)}V${n(body - r)}A${n(r)} ${n(r)} 0 0 1 ${pt(w - r, body)}`
        + `H${n(w * 0.36)}L${pt(w * 0.2, h)}L${pt(w * 0.22, body)}H${n(r)}A${n(r)} ${n(r)} 0 0 1 ${pt(0, body - r)}V${n(r)}A${n(r)} ${n(r)} 0 0 1 ${pt(r, 0)}Z`;
    }
    case 'ring': return ellipse(w / 2, h / 2, w / 2, h / 2) + ellipse(w / 2, h / 2, w * 0.3, h * 0.3);
    default: return polygon([[0, 0], [1, 0], [1, 1], [0, 1]], w, h);
  }
}

/**
 * 形状里放文字的区域（相对形状框的比例 x、y、w、h）：三角形、箭头这类形状的字要往实心的部分收。
 */
export function shapeTextBox(shape: string): { x: number; y: number; w: number; h: number } {
  switch (shape) {
    case 'triangle': return { x: 0.25, y: 0.45, w: 0.5, h: 0.5 };
    case 'right-triangle': return { x: 0.05, y: 0.5, w: 0.5, h: 0.45 };
    case 'diamond': case 'star': case 'star-4': return { x: 0.25, y: 0.25, w: 0.5, h: 0.5 };
    case 'arrow-right': return { x: 0.04, y: 0.28, w: 0.66, h: 0.44 };
    case 'arrow-double': return { x: 0.22, y: 0.28, w: 0.56, h: 0.44 };
    case 'chevron': return { x: 0.26, y: 0.1, w: 0.5, h: 0.8 };
    case 'bubble': return { x: 0.08, y: 0.06, w: 0.84, h: 0.66 };
    case 'ellipse': case 'ring': return { x: 0.15, y: 0.15, w: 0.7, h: 0.7 };
    default: return { x: 0.08, y: 0.08, w: 0.84, h: 0.84 };
  }
}
