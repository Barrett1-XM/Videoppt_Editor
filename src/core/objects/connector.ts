import type { ConnectorSide, LineAttachment, LineObject, SlideObject } from '../model/types';
import { lineEnds, objectBox, toLocal, toWorld, type Box, type Vec2 } from './geometry';
import { SIZE_MIN, normalizeRotation } from './normalize';

/**
 * 连接线：线条的一端或两端接在别的自由元素上（LineObject.from / to）。
 *
 * 接上以后，线的位置、长度、角度不再由用户摆，而是每次文档变化时由两端接的元素算出来（routeConnectors），
 * 所以拖动、缩放、旋转、对齐形状时，线一直连着。接的边是 auto 时，选朝着线另一端的那条边，
 * 形状挪到另一侧时线会自动换边。
 *
 * 只能接在大小确定的元素上：文本框的高度要排版以后才知道，线条接线条没有意义，这两种不能接。
 */

export type FixedSide = Exclude<ConnectorSide, 'auto'>;
export const CONNECTOR_SIDES: readonly FixedSide[] = ['n', 'e', 's', 'w'];

/** 能不能把连接线接在这个元素上 */
export const canConnect = (o: SlideObject | undefined): o is Exclude<SlideObject, { kind: 'line' | 'text' }> =>
  !!o && o.kind !== 'line' && o.kind !== 'text';

/** 每条边中点在元素自己坐标里的方向（中心为原点，y 向上） */
const SIDE_DIR: Record<FixedSide, Vec2> = { n: [0, 1], e: [1, 0], s: [0, -1], w: [-1, 0] };

/** 元素某条边的中点（舞台坐标），跟着元素旋转 */
export function anchorPoint(box: Box, side: FixedSide): Vec2 {
  const [dx, dy] = SIDE_DIR[side];
  return toWorld(box, [(dx * box.w) / 2, (dy * box.h) / 2]);
}

/** 朝着 toward 那一点的那条边：按元素自己的方向比较横、竖哪个更"出界" */
export function facingSide(box: Box, toward: Vec2): FixedSide {
  const [lx, ly] = toLocal(box, toward);
  const nx = lx / Math.max(box.w / 2, 1e-6), ny = ly / Math.max(box.h / 2, 1e-6);
  if (Math.abs(nx) >= Math.abs(ny)) return nx >= 0 ? 'e' : 'w';
  return ny >= 0 ? 'n' : 's';
}

/** 离 p 最近的一条边和那条边中点的距离（拖线头时判断"对准了哪条边"） */
export function nearestSide(box: Box, p: Vec2): { side: FixedSide; distance: number } {
  let best: { side: FixedSide; distance: number } = { side: 'n', distance: Infinity };
  for (const side of CONNECTOR_SIDES) {
    const a = anchorPoint(box, side);
    const d = Math.hypot(a[0] - p[0], a[1] - p[1]);
    if (d < best.distance) best = { side, distance: d };
  }
  return best;
}

type Lookup = (id: string) => SlideObject | undefined;

/** 一端接的元素的框；没接、接的元素不在了或不能接时返回 undefined */
function attachedBox(a: LineAttachment | undefined, self: string, find: Lookup): Box | undefined {
  if (!a || a.id === self) return undefined;
  const o = find(a.id);
  return canConnect(o) ? objectBox(o) : undefined;
}

/**
 * 连接线两端此刻应该在的位置（舞台坐标）。没接的一端保持原位；接了的一端在元素的边的中点上，
 * auto 时选朝着另一端的那条边（另一端也接了元素时朝着那个元素的中心，两端互相"看着"对方）。
 */
export function connectorEnds(line: LineObject, find: Lookup): [Vec2, Vec2] {
  const [p0, p1] = lineEnds(line);
  const b0 = attachedBox(line.from, line.id, find), b1 = attachedBox(line.to, line.id, find);
  const center = (b: Box): Vec2 => [b.x, b.y];
  const end = (box: Box | undefined, a: LineAttachment | undefined, own: Vec2, other: Vec2): Vec2 => {
    if (!box || !a) return own;
    return anchorPoint(box, a.side === 'auto' ? facingSide(box, other) : a.side);
  };
  const t0 = b1 ? center(b1) : p1;
  const t1 = b0 ? center(b0) : p0;
  return [end(b0, line.from, p0, t0), end(b1, line.to, p1, t1)];
}

const round3 = (v: number) => Math.round(v * 1000) / 1000;

/** 由两个端点得到线条的位置、长度、角度（不吸附，和 lineFromEnds 不同：连接线必须精确落在边上） */
export function lineThrough(a: Vec2, b: Vec2): Pick<LineObject, 'x' | 'y' | 'w' | 'rotation'> {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  return {
    x: round3((a[0] + b[0]) / 2),
    y: round3((a[1] + b[1]) / 2),
    w: round3(Math.max(SIZE_MIN, Math.hypot(dx, dy))),
    rotation: normalizeRotation((Math.atan2(-dy, dx) * 180) / Math.PI),
  };
}

/**
 * 按两端接的元素重新摆一页里的连接线。接的元素不在了（被删掉）、或者变成不能接的，那一端断开，线留在原处。
 * 没有任何变化时返回原数组。
 */
export function routeConnectors(objects: SlideObject[]): SlideObject[] {
  if (!objects.some((o) => o.kind === 'line' && (o.from || o.to))) return objects;
  const byId = new Map(objects.map((o) => [o.id, o]));
  const find: Lookup = (id) => byId.get(id);
  let changed = false;
  const next = objects.map((o) => {
    if (o.kind !== 'line' || (!o.from && !o.to)) return o;
    let line: LineObject = o;
    for (const key of ['from', 'to'] as const) {
      const a = line[key];
      if (a && !attachedBox(a, line.id, find)) {
        const { [key]: _gone, ...rest } = line;
        line = rest as LineObject;
      }
    }
    if (line.from || line.to) {
      const [a, b] = connectorEnds(line, find);
      const g = lineThrough(a, b);
      const rotation = g.rotation || undefined;
      if (g.x !== line.x || g.y !== line.y || g.w !== line.w || rotation !== line.rotation) {
        line = { ...line, x: g.x, y: g.y, w: g.w };
        if (rotation) line.rotation = rotation; else delete line.rotation;
      }
    }
    if (line !== o) changed = true;
    return line;
  });
  return changed ? next : objects;
}

/** 复制粘贴一组元素时，连接线接的元素换成副本；接的元素没有一起复制的那一端断开 */
export function remapAttachment(a: LineAttachment | undefined, ids: ReadonlyMap<string, string>): LineAttachment | undefined {
  const id = a && ids.get(a.id);
  return a && id ? { ...a, id } : undefined;
}
