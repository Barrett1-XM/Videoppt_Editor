import type { DiagramColors, DiagramItem, DiagramLayout, DiagramObject } from '../model/types';
import { createId } from '../model/ids';
import { STAGE } from '../layout/stage';
import { paletteColor } from './chart';
import { mixColor } from './table';
import type { Vec2 } from './geometry';

/**
 * 智能图示（DiagramObject）：用户只填条目，图形、排版、连接线由这里按版式算出来。
 * 这里是纯函数：版式目录、数据规则、几何（每个图形在哪、多大、文字放在哪、连线怎么走）、配色。
 * 怎么画在 engine/objects/diagram.ts。
 *
 * 几何用元素自己的坐标：原点在左上角，y 向下，单位是舞台单位（和表格的网格一样）。
 */

/** 标题的缺省字高和范围；说明文字是标题的 DETAIL_SCALE 倍 */
export const DIAGRAM_TEXT_SIZE = 0.2;
export const DIAGRAM_TEXT_MIN = 0.08;
export const DIAGRAM_TEXT_MAX = 0.6;
export const DIAGRAM_DETAIL_SCALE = 0.72;
/** 条目总数上限（换到条目更少的版式时，多出来的保留但不画） */
export const DIAGRAM_ITEMS_MAX = 15;
export const DIAGRAM_TEXT_CHARS = 40;
export const DIAGRAM_DETAIL_CHARS = 80;
/** 层级版式最多几层（0 起） */
export const DIAGRAM_LEVEL_MAX = 3;
/** 逐项出现：相邻两批相隔多久、每一批用多久出现（秒，动画时间） */
export const DIAGRAM_STAGGER = 0.22;
export const DIAGRAM_REVEAL = 0.5;

export interface DiagramLayoutInfo {
  id: DiagramLayout;
  label: string;
  description: string;
  /** 这个版式画几项：少于 min 时照画（空位留着），多于 max 时只画前 max 项 */
  min: number;
  max: number;
  /** 插入时的大小（舞台单位） */
  size: [number, number];
  sample: DiagramItem[];
}

const items = (...list: (string | [string, string] | [string, string, number])[]): DiagramItem[] =>
  list.map((x) => {
    if (typeof x === 'string') return { text: x };
    const [text, detail, level] = x;
    const it: DiagramItem = { text };
    if (detail) it.detail = detail;
    if (level) it.level = level;
    return it;
  });

export const DIAGRAM_LAYOUTS: readonly DiagramLayoutInfo[] = [
  {
    id: 'process', label: '流程', description: '几个步骤从左到右，箭头相连', min: 2, max: 7, size: [8.4, 2.2],
    sample: items(['需求调研', '访谈 30 位用户'], ['方案设计', '确定核心功能'], ['开发测试', '两周一个版本'], ['上线运营', '持续迭代']),
  },
  {
    id: 'chevron', label: '箭头流程', description: '首尾相接的箭头，强调推进', min: 2, max: 6, size: [8.4, 1.5],
    sample: items('发现问题', '提出方案', '验证效果', '规模推广'),
  },
  {
    id: 'cycle', label: '循环', description: '首尾相连的闭环，例如 PDCA', min: 2, max: 8, size: [5, 4.2],
    sample: items('计划', '执行', '检查', '改进'),
  },
  {
    id: 'hierarchy', label: '层级', description: '组织结构、目标拆解，按缩进分层', min: 1, max: DIAGRAM_ITEMS_MAX, size: [8, 3.6],
    sample: items(['项目负责人', '张三'], ['技术', '', 1], ['硬件', '', 2], ['软件', '', 2], ['市场', '', 1], ['运营', '', 1]),
  },
  {
    id: 'pyramid', label: '金字塔', description: '自下而上的层次，底层是基础', min: 2, max: 6, size: [6, 3.8],
    sample: items('愿景', '战略', '战术', '执行'),
  },
  {
    id: 'funnel', label: '漏斗', description: '逐层收窄，例如转化漏斗', min: 2, max: 6, size: [6, 3.8],
    sample: items(['曝光', '100 万'], ['点击', '12 万'], ['注册', '3 万'], ['付费', '4500']),
  },
  {
    id: 'matrix', label: '四象限', description: '两个维度分出的四类', min: 4, max: 4, size: [6.4, 4],
    sample: items(['明星业务', '高增长 · 高份额'], ['问题业务', '高增长 · 低份额'], ['现金牛', '低增长 · 高份额'], ['瘦狗业务', '低增长 · 低份额']),
  },
  {
    id: 'venn', label: '韦恩图', description: '两三个集合的交叠', min: 2, max: 3, size: [6, 4],
    sample: items('技术', '市场', '团队'),
  },
];

export const findDiagramLayout = (id: unknown) => DIAGRAM_LAYOUTS.find((l) => l.id === id);
export const isDiagramLayout = (v: unknown): v is DiagramLayout => !!findDiagramLayout(v);
const layoutInfo = (id: DiagramLayout) => findDiagramLayout(id)!;

/** 这个版式实际画出来的条目（多出来的不画） */
export const shownItems = (o: Pick<DiagramObject, 'layout' | 'items'>) => o.items.slice(0, layoutInfo(o.layout).max);

export function createDiagram(layout: DiagramLayout = 'process'): DiagramObject {
  const info = layoutInfo(layout);
  return { id: createId(), kind: 'diagram', x: 0, y: 0, w: info.size[0], h: info.size[1], layout, items: structuredClone(info.sample) };
}

/**
 * 换版式：条目不变（少于新版式最少项数时，用新版式的示例补齐）；框按新版式的比例调整，宽度尽量不变、
 * 但不超过画面高度的 85%，中心不动。
 */
export function switchDiagramLayout(o: DiagramObject, layout: DiagramLayout): Pick<DiagramObject, 'layout' | 'items' | 'w' | 'h'> {
  const info = layoutInfo(layout);
  const list = [...o.items];
  for (let i = list.length; i < info.min; i++) list.push({ ...info.sample[i % info.sample.length] });
  const aspect = info.size[0] / info.size[1];
  const maxH = STAGE.h * 0.85;
  let w = o.w, h = o.w / aspect;
  if (h > maxH) { h = maxH; w = h * aspect; }
  const r = (v: number) => Math.round(v * 1000) / 1000;
  return { layout, items: list, w: r(w), h: r(h) };
}

// ---------- 数据规则 ----------

const clip = (s: unknown, max: number) => (typeof s === 'string' ? Array.from(s.replace(/\s+/g, ' ')).slice(0, max).join('') : '');

/**
 * 规范化条目：至少一条，最多 DIAGRAM_ITEMS_MAX 条；文字压成一行并截断（首尾空格保留，用户可能正在打字）；
 * 层级从 0 开始、每一条最多比上一条深一层（缩进不能跳级）。
 */
export function normalizeDiagramItems(raw: unknown): DiagramItem[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out: DiagramItem[] = [];
  let prev = -1;
  for (const r of raw.slice(0, DIAGRAM_ITEMS_MAX)) {
    if (!r || typeof r !== 'object') continue;
    const x = r as Record<string, unknown>;
    const it: DiagramItem = { text: clip(x.text, DIAGRAM_TEXT_CHARS) };
    const detail = clip(x.detail, DIAGRAM_DETAIL_CHARS);
    if (detail.trim()) it.detail = detail;
    const want = typeof x.level === 'number' && Number.isFinite(x.level) ? Math.round(x.level) : 0;
    const level = Math.max(0, Math.min(DIAGRAM_LEVEL_MAX, want, prev + 1));
    if (level) it.level = level;
    prev = level;
    out.push(it);
  }
  return out.length ? out : undefined;
}

export const isDiagramColors = (v: unknown): v is DiagramColors => v === 'accent' || v === 'multi';

// ---------- 配色 ----------

/** 主题色深浅最多混入多少"淡向色" */
const SHADE_MAX = 0.4;

/**
 * 每一项的填充色（CSS）。
 * 主题色深浅：从主题色逐项向 fadeTo 过渡（最多混入 SHADE_MAX）。浅色画面淡向白色；深色画面淡向背景色，
 * 不会变成发光的浅色块，上面的白字始终看得清。多彩：主题色之后按图表调色板。
 * 韦恩图的圆是半透明叠在一起的，用多彩更容易分清，所以缺省就是多彩。
 */
export function diagramFills(o: Pick<DiagramObject, 'layout' | 'items' | 'colors'>, accent: string, fadeTo = '#ffffff'): string[] {
  const n = shownItems(o).length;
  const multi = (o.colors ?? defaultColors(o.layout)) === 'multi';
  return Array.from({ length: n }, (_, i) => (multi ? paletteColor(i, accent) : mixColor(accent, fadeTo, n > 1 ? (i / (n - 1)) * SHADE_MAX : 0)));
}

export const defaultColors = (layout: DiagramLayout): DiagramColors => (layout === 'venn' ? 'multi' : 'accent');

// ---------- 几何 ----------

/** 元素里的一块矩形区域（左上角起，y 向下） */
export interface DiagramRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** 一项的图形 */
export interface DiagramNode {
  /** 第几项（条目的序号） */
  index: number;
  /** 圆角矩形、圆、多边形（箭头、梯形） */
  shape: 'rect' | 'circle' | 'poly';
  /** 外接框；圆的外接框是正方形 */
  box: DiagramRect;
  /** 多边形的顶点 */
  points?: Vec2[];
  /** 圆角半径（rect） */
  radius?: number;
  /** 文字放在这里，居中 */
  text: DiagramRect;
  /** 半透明（韦恩图） */
  translucent?: boolean;
  /** 第几批出现（0 起） */
  step: number;
}

/** 连接线：折线或圆弧，可以带箭头 */
export type DiagramLink =
  | { kind: 'line'; points: Vec2[]; arrow: boolean; step: number }
  | { kind: 'arc'; center: Vec2; r: number; from: number; to: number; arrow: boolean; step: number };

export interface DiagramGeometry {
  nodes: DiagramNode[];
  links: DiagramLink[];
  /** 一共几批（入场时逐批出现） */
  steps: number;
}

const inset = (r: DiagramRect, d: number): DiagramRect => ({ x: r.x + d, y: r.y + d, w: Math.max(0.01, r.w - d * 2), h: Math.max(0.01, r.h - d * 2) });

/** 按版式算出每一项的图形和连接线 */
export function layoutDiagram(o: Pick<DiagramObject, 'layout' | 'items' | 'w' | 'h'>): DiagramGeometry {
  const list = shownItems(o);
  const geo = LAYOUTS[o.layout](list, o.w, o.h);
  const steps = Math.max(0, ...geo.nodes.map((n) => n.step), ...geo.links.map((l) => l.step)) + 1;
  return { ...geo, steps };
}

type LayoutFn = (items: DiagramItem[], W: number, H: number) => Omit<DiagramGeometry, 'steps'>;

const LAYOUTS: Record<DiagramLayout, LayoutFn> = {
  process(items, W, H) {
    const n = Math.max(1, items.length);
    const a = Math.min(Math.max(W * 0.05, 0.25), 0.6);
    const bw = (W - (n - 1) * a) / n;
    const bh = Math.min(H, Math.max(bw * 0.62, H * 0.55));
    const y = (H - bh) / 2;
    const nodes: DiagramNode[] = [];
    const links: DiagramLink[] = [];
    items.forEach((_, i) => {
      const box = { x: i * (bw + a), y, w: bw, h: bh };
      const r = Math.min(bw, bh) * 0.12;
      nodes.push({ index: i, shape: 'rect', box, radius: r, text: inset(box, Math.min(bw, bh) * 0.1), step: i });
      if (i > 0) {
        const x0 = box.x - a;
        links.push({ kind: 'line', points: [[x0 + a * 0.18, H / 2], [box.x - a * 0.18, H / 2]], arrow: true, step: i });
      }
    });
    return { nodes, links };
  },

  chevron(items, W, H) {
    const n = Math.max(1, items.length);
    const ch = Math.min(H, (W / n) * 0.62);
    const d = ch * 0.32, gap = ch * 0.06;
    const cw = (W + (n - 1) * (d - gap)) / n;
    const y0 = (H - ch) / 2, y1 = y0 + ch, ym = H / 2;
    const nodes = items.map((_, i): DiagramNode => {
      const x = i * (cw - d + gap);
      const points: Vec2[] = i === 0
        ? [[x, y0], [x + cw - d, y0], [x + cw, ym], [x + cw - d, y1], [x, y1]]
        : [[x, y0], [x + cw - d, y0], [x + cw, ym], [x + cw - d, y1], [x, y1], [x + d, ym]];
      const left = x + (i === 0 ? ch * 0.18 : d * 1.1);
      const right = x + cw - d * 0.9;
      return { index: i, shape: 'poly', box: { x, y: y0, w: cw, h: ch }, points, text: { x: left, y: y0 + ch * 0.12, w: Math.max(0.01, right - left), h: ch * 0.76 }, step: i };
    });
    return { nodes, links: [] };
  },

  cycle(items, W, H) {
    const n = Math.max(1, items.length);
    const R0 = Math.min(W, H) / 2;
    const s = Math.sin(Math.PI / n);
    const r = Math.min(R0 * 0.34, ((R0 * s) / (1 + s)) * 0.9);
    const R = n === 1 ? 0 : R0 - r;
    const cx = W / 2, cy = H / 2;
    const angle = (i: number) => -Math.PI / 2 + (i * 2 * Math.PI) / n;
    const nodes = items.map((_, i): DiagramNode => {
      const px = cx + R * Math.cos(angle(i)), py = cy + R * Math.sin(angle(i));
      const t = r * 1.45;
      return { index: i, shape: 'circle', box: { x: px - r, y: py - r, w: r * 2, h: r * 2 }, text: { x: px - t / 2, y: py - t / 2, w: t, h: t }, step: i };
    });
    const links: DiagramLink[] = [];
    if (n > 1) {
      // 弧线从一个圆的边上出发，到下一个圆的边上为止（留一点空）
      const half = 2 * Math.asin(Math.min(1, r / (2 * R))) + 0.08;
      const span = (2 * Math.PI) / n;
      if (span > half * 2 + 0.05) {
        for (let i = 0; i < n; i++) {
          links.push({ kind: 'arc', center: [cx, cy], r: R, from: angle(i) + half, to: angle(i) + span - half, arrow: true, step: (i + 1) % n || n - 1 });
        }
      }
    }
    return { nodes, links };
  },

  hierarchy(items, W, H) {
    const n = items.length;
    // 按缩进建树：每一项的上级是它前面最近的、层级比它浅的那一项
    const parent: number[] = [];
    const children: number[][] = items.map(() => []);
    const roots: number[] = [];
    items.forEach((it, i) => {
      const lv = it.level ?? 0;
      let p = -1;
      for (let j = i - 1; j >= 0; j--) if ((items[j].level ?? 0) < lv) { p = j; break; }
      parent.push(p);
      if (p < 0) roots.push(i); else children[p].push(i);
    });
    const depth = (i: number): number => (parent[i] < 0 ? 0 : depth(parent[i]) + 1);
    const depths = items.map((_, i) => depth(i));
    const rows = Math.max(1, ...depths.map((d) => d + 1));
    // 叶子按顺序占格，上级放在第一个和最后一个下级的正中间
    const slot: number[] = new Array(n).fill(0);
    let leaves = 0;
    const place = (i: number) => {
      if (!children[i].length) { slot[i] = leaves++; return; }
      children[i].forEach(place);
      slot[i] = (slot[children[i][0]] + slot[children[i][children[i].length - 1]]) / 2;
    };
    roots.forEach(place);
    const slotW = W / Math.max(1, leaves);
    const rowH = H / rows;
    const bw = Math.min(slotW * 0.88, W * 0.34);
    const bh = Math.min(rowH * 0.62, Math.max(bw * 0.55, rowH * 0.4));
    const top = (d: number) => d * rowH + (rowH - bh) / 2;
    const nodes = items.map((_, i): DiagramNode => {
      const cx = (slot[i] + 0.5) * slotW;
      const box = { x: cx - bw / 2, y: top(depths[i]), w: bw, h: bh };
      return { index: i, shape: 'rect', box, radius: Math.min(bw, bh) * 0.14, text: inset(box, Math.min(bw, bh) * 0.08), step: depths[i] };
    });
    const links: DiagramLink[] = [];
    items.forEach((_, i) => {
      const p = parent[i];
      if (p < 0) return;
      const px = (slot[p] + 0.5) * slotW, cx = (slot[i] + 0.5) * slotW;
      const y0 = top(depths[p]) + bh, y1 = top(depths[i]);
      const mid = (y0 + y1) / 2;
      links.push({ kind: 'line', points: [[px, y0], [px, mid], [cx, mid], [cx, y1]], arrow: false, step: depths[i] });
    });
    return { nodes, links };
  },

  pyramid: (items, W, H) => stacked(items, W, H, 'pyramid'),
  funnel: (items, W, H) => stacked(items, W, H, 'funnel'),

  matrix(items, W, H) {
    const g = Math.min(W, H) * 0.03;
    const cw = (W - g) / 2, ch = (H - g) / 2;
    const nodes = items.map((_, i): DiagramNode => {
      const box = { x: (i % 2) * (cw + g), y: Math.floor(i / 2) * (ch + g), w: cw, h: ch };
      return { index: i, shape: 'rect', box, radius: Math.min(cw, ch) * 0.06, text: inset(box, Math.min(cw, ch) * 0.12), step: i };
    });
    return { nodes, links: [] };
  },

  venn(items, W, H) {
    const n = items.length;
    let centers: Vec2[];
    let r: number;
    if (n <= 1) {
      r = Math.min(W, H) / 2;
      centers = [[W / 2, H / 2]];
    } else if (n === 2) {
      r = Math.min(H / 2, W / 3.2);
      centers = [[W / 2 - r * 0.6, H / 2], [W / 2 + r * 0.6, H / 2]];
    } else {
      // 三个圆：上一个、左下、右下；整体在框里居中
      r = Math.min(H / 2.93, W / 3.24);
      const up = r * 0.55, down = r * 0.38;
      const cy = H / 2 + (up - down) / 2;
      centers = [[W / 2, cy - up], [W / 2 - r * 0.62, cy + down], [W / 2 + r * 0.62, cy + down]];
    }
    // 文字放在每个圆不和别人重叠的那一侧：从整体中心往这个圆的中心再推出去一些
    const gx = centers.reduce((a, c) => a + c[0], 0) / centers.length;
    const gy = centers.reduce((a, c) => a + c[1], 0) / centers.length;
    const nodes = items.map((_, i): DiagramNode => {
      const [x, y] = centers[i];
      const dx = x - gx, dy = y - gy, len = Math.hypot(dx, dy) || 1;
      const push = n > 1 ? r * 0.42 : 0;
      const tx = x + (dx / len) * push, ty = y + (dy / len) * push;
      const tw = r * (n > 1 ? 1.0 : 1.4), th = r * 0.8;
      return { index: i, shape: 'circle', box: { x: x - r, y: y - r, w: r * 2, h: r * 2 }, text: { x: tx - tw / 2, y: ty - th / 2, w: tw, h: th }, translucent: n > 1, step: i };
    });
    return { nodes, links: [] };
  },
};

/** 金字塔（上窄下宽，自下而上出现）和漏斗（上宽下窄，自上而下出现）：一层一个梯形 */
function stacked(items: DiagramItem[], W: number, H: number, kind: 'pyramid' | 'funnel'): Omit<DiagramGeometry, 'steps'> {
  const n = Math.max(1, items.length);
  const pw = Math.min(W, H * (kind === 'pyramid' ? 1.35 : 1.6));
  const x0 = (W - pw) / 2;
  const gap = H * 0.025;
  const lh = (H - (n - 1) * gap) / n;
  // f：从上往下的位置（0～1），返回这个高度上的宽度
  const width = (f: number) => (kind === 'pyramid' ? pw * (0.16 + 0.84 * f) : pw * (1 - 0.7 * f));
  const nodes = items.map((_, i): DiagramNode => {
    const ya = i * (lh + gap), yb = ya + lh;
    const wa = width(ya / H), wb = width(yb / H);
    const cx = x0 + pw / 2;
    const points: Vec2[] = [[cx - wa / 2, ya], [cx + wa / 2, ya], [cx + wb / 2, yb], [cx - wb / 2, yb]];
    const tw = ((wa + wb) / 2) * 0.8;
    return {
      index: i, shape: 'poly', box: { x: cx - Math.max(wa, wb) / 2, y: ya, w: Math.max(wa, wb), h: lh }, points,
      text: { x: cx - tw / 2, y: ya + lh * 0.08, w: tw, h: lh * 0.84 },
      step: kind === 'pyramid' ? n - 1 - i : i,
    };
  });
  return { nodes, links: [] };
}

/** 第 step 批在动画时间 t 的出现进度（0～1，未缓动）。start 是整个图示开始入场的时间 */
export function diagramStepProgress(t: number, start: number, step: number): number {
  return Math.max(0, Math.min(1, (t - start - step * DIAGRAM_STAGGER) / DIAGRAM_REVEAL));
}

/** 整个图示入场完毕需要多久（秒） */
export const diagramRevealDuration = (steps: number) => Math.max(0, steps - 1) * DIAGRAM_STAGGER + DIAGRAM_REVEAL;

/**
 * 舞台上的一点落在图示的第几项上（双击图形时用来找到要改的那一项）；没落在任何一项上返回 null。
 * 按外接框判断，图形之间的空隙不算。
 */
export function diagramItemAt(o: DiagramObject, p: Vec2): number | null {
  // 转到图示自己的坐标（和 geometry.ts 的 toLocal 一样；这里不引用它，免得 geometry ↔ diagram 循环引用）
  const a = ((o.rotation ?? 0) * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  const dx = p[0] - o.x, dy = p[1] - o.y;
  const x = dx * c - dy * s + o.w / 2, y = o.h / 2 - (dx * s + dy * c);
  const hit = layoutDiagram(o).nodes.find((n) => x >= n.box.x && x <= n.box.x + n.box.w && y >= n.box.y && y <= n.box.y + n.box.h);
  return hit ? hit.index : null;
}

/** 图层列表里的名字 */
export function diagramLabel(o: DiagramObject): string {
  const first = o.items.find((it) => it.text.trim())?.text.trim();
  return `${layoutInfo(o.layout).label}图示${first ? `：${first}` : ''}`;
}
