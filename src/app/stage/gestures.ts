import type { ScreenPoint, ScreenRect, SlideView } from '../../engine';
import type { ConnectorSide, LineAttachment, Slide, SlideObject } from '../../core/model/types';
import type { EditorStore } from '../../core/store/EditorStore';
import { findSlide } from '../../core/model/queries';
import { replaceObjects, setElementLayout, setItemPositions, updateObject } from '../../core/commands';
import { collectTargets, resolveLayout, snapRect, type SnapTargets, type SpacingHint } from '../../core/layout';
import {
  CORNER_HANDLES, boundsOf, boxCorners, canConnect, findObject, groupScale, isCorner, isMovable, itemPosition, lineEnds, lineFromEnds, nearestSide,
  objectBox, objectRef, resizeBox, rotationAt, scaleObject, toLocal, type Box, type Handle, type Vec2,
} from '../../core/objects';

/**
 * 画布上的拖动手势：移动（带吸附）、拖手柄改大小、旋转、拖线条端点、整体缩放、框选。
 *
 * 每个手势在按下时记住起始状态，之后每次鼠标移动都从起始状态重新算（不累加），所以来回拖不会有误差；
 * 一次拖动里的所有修改用同一个 mergeKey，只算一步撤销，松手时 sealHistory。
 * 画面坐标（0～1，y 向下）和舞台坐标（y 向上）之间的换算交给 SlideView，这里只处理规则。
 */

/** 按住的修饰键 */
export interface Modifiers {
  shift: boolean;
  alt: boolean;
}

/** 手势要显示的辅助信息 */
export interface GestureFeedback {
  guides?: SnapTargets | null;
  /** 等距吸附时一样大的间距 */
  spacing?: SpacingHint[];
  marquee?: ScreenRect | null;
  /** 拖线头时对准的元素（引用）和边：画出这个元素的四个接点，对准的那个高亮 */
  connect?: { ref: string; side: ConnectorSide } | null;
}

export interface Gesture {
  update(p: ScreenPoint, mods: Modifiers): GestureFeedback | void;
  end(): void;
}

export interface GestureContext {
  store: EditorStore;
  /** 按下时这一页的样子 */
  slide: Slide;
  view: SlideView;
  /** 画布的像素大小（像素阈值换算用） */
  px: { w: number; h: number };
  /** 除了别的元素以外还要吸附的线（画面中线和边距、参考线、网格），画面坐标。没有 = 画面自身的参考线 */
  snapBase?: SnapTargets;
}

/** 鼠标移动超过这么多像素才算拖动，否则只是点选 */
export const DRAG_START_PX = 3;
/** 离参考线这么多像素以内会吸附 */
const SNAP_PX = 6;
/** 按住 Shift 旋转、拖线条端点时的角度步长 */
const ANGLE_STEP = 15;

const passedThreshold = (ctx: GestureContext, a: ScreenPoint, b: ScreenPoint) =>
  Math.hypot((b[0] - a[0]) * ctx.px.w, (b[1] - a[1]) * ctx.px.h) >= DRAG_START_PX;

/** 拖动时舞台平面上的点；镜头和平面平行时总有值，万一没有就停在上一个位置 */
function stageAt(ctx: GestureContext, p: ScreenPoint, fallback: Vec2): Vec2 {
  return ctx.view.stagePoint(p) ?? fallback;
}

/**
 * 移动选中的东西。refs 里锁定的不动。吸附到画面中线和边距、参考线、网格和其他东西的边、中线；Alt 不吸附；
 * Shift 只沿起步时位移更大的那个方向移动。
 */
export function moveGesture(ctx: GestureContext, refs: readonly string[], start: ScreenPoint): Gesture {
  const moving = refs.filter((r) => isMovable(ctx.slide, r));
  const origins = new Map(moving.map((r) => [r, itemPosition(ctx.slide, r)] as const));
  const startRect = ctx.view.itemsRect(moving);
  const others = ctx.view.itemRefs().filter((r) => !refs.includes(r)).map((r) => ctx.view.itemRect(r)).filter((r): r is ScreenRect => !!r);
  const targets = collectTargets(others, ctx.snapBase);
  let started = false;

  return {
    update(p, mods) {
      if (!moving.length || !startRect) return;
      if (!started && !passedThreshold(ctx, start, p)) return;
      started = true;
      let dx = p[0] - start[0], dy = p[1] - start[1];
      if (mods.shift) {
        if (Math.abs(dx * ctx.px.w) > Math.abs(dy * ctx.px.h)) dy = 0;
        else dx = 0;
      }
      let guides: SnapTargets | null = null;
      let spacing: SpacingHint[] = [];
      if (!mods.alt) {
        const snap = snapRect({ ...startRect, x: startRect.x + dx, y: startRect.y + dy }, targets, { x: SNAP_PX / ctx.px.w, y: SNAP_PX / ctx.px.h }, others);
        // 按住 Shift 只沿一个方向移动时，另一个方向不吸附
        const freeX = !mods.shift || !!dx, freeY = !mods.shift || !!dy;
        if (freeX) dx += snap.dx;
        if (freeY) dy += snap.dy;
        guides = { x: freeX ? snap.guides.x : [], y: freeY ? snap.guides.y : [] };
        spacing = snap.spacing.filter((h) => (h.axis === 'x' ? freeX : freeY));
      }
      const to: ScreenPoint = [start[0] + dx, start[1] + dy];
      const positions: Record<string, [number, number]> = {};
      for (const ref of moving) {
        const o = origins.get(ref);
        if (!o) continue;
        // 屏幕上的位移按每个东西自己所在的平面换算：镜头有透视、倾斜时也能紧跟鼠标
        const [wx, wy] = ctx.view.itemDragDelta(ref, start, to);
        positions[ref] = [o[0] + wx, o[1] + wy];
      }
      ctx.store.dispatch(setItemPositions(ctx.slide.id, positions, '移动', 'drag'));
      return { guides, spacing };
    },
    end: () => ctx.store.sealHistory(),
  };
}

/** 图片、图标拖角时缺省保持比例（按住 Shift 反过来）；形状、文本框缺省自由（按住 Shift 保持） */
const keepsAspect = (o: SlideObject) => o.kind === 'image' || o.kind === 'icon';

/**
 * 拖一个自由元素的手柄改大小。文本框：左右手柄改宽度（字号不变，重新折行），上下手柄把框拉高
 * （不会比文字矮，拉到和文字一样高就恢复"高度随文字"），拖角整体缩放（字号一起变）；
 * 表格：改宽高，字号不变（行高按比例变，放不下字的行不会比字矮）；其他元素：对边固定改宽高。
 */
export function resizeGesture(ctx: GestureContext, id: string, handle: Handle): Gesture {
  const o = findObject(ctx.slide, id)!;
  const size = ctx.view.objectSize(id);
  const box = objectBox(o, size?.h);
  const label = '调整大小';
  return {
    update(p, mods) {
      const pointer = stageAt(ctx, p, [box.x, box.y]);
      if (o.kind === 'text' && isCorner(handle)) {
        const r = resizeBox(box, handle, pointer, { keepAspect: true });
        const fixed = boxCorners(box)[CORNER_HANDLES.indexOf(opposite(handle))];
        ctx.store.dispatch(replaceObjects(ctx.slide.id, [scaleObject(o, r.w / box.w, fixed)], label, 'resize'));
        return;
      }
      if (o.kind === 'text' && (handle === 'n' || handle === 's')) {
        ctx.store.dispatch(updateObject(ctx.slide.id, id, textBoxHeight(box, handle, pointer, size?.fitH ?? box.h), label, 'resize'));
        return;
      }
      if (o.kind === 'table') {
        // 表格：宽度改列宽（按比例），高度按比例改各行的最小行高，字号不变
        const r = resizeBox(box, handle, pointer, { keepAspect: isCorner(handle) && mods.shift });
        const k = r.h / box.h;
        ctx.store.dispatch(updateObject(ctx.slide.id, id, { x: r.x, y: r.y, w: r.w, rows: o.rows.map((v) => v * k) }, label, 'resize'));
        return;
      }
      const keepAspect = isCorner(handle) && keepsAspect(o) !== mods.shift;
      const r = resizeBox(box, handle, pointer, { keepAspect });
      const patch = o.kind === 'text' ? { x: r.x, y: r.y, w: r.w } : r;
      ctx.store.dispatch(updateObject(ctx.slide.id, id, patch, label, 'resize'));
    },
    end: () => ctx.store.sealHistory(),
  };
}

/** 文本框拉高：对边固定，不比文字矮；和文字差不多高时恢复"高度随文字"（h 去掉） */
function textBoxHeight(box: Box, handle: 'n' | 's', pointer: Vec2, fitH: number) {
  const r = resizeBox(box, handle, pointer, { minSize: fitH });
  return { x: r.x, y: r.y, h: r.h - fitH < TEXT_FIT_SLOP ? undefined : r.h };
}

/** 文本框拉到离文字高度这么近（舞台单位）就算"和文字一样高" */
const TEXT_FIT_SLOP = 0.03;

function opposite(h: Handle): Handle {
  const flip: Record<string, string> = { n: 's', s: 'n', e: 'w', w: 'e' };
  return h.split('').map((c) => flip[c]).join('') as Handle;
}

/** 拖旋转手柄：靠近 0°、45°、90°…… 时吸附；按住 Shift 按 15° 一档 */
export function rotateGesture(ctx: GestureContext, id: string): Gesture {
  const o = findObject(ctx.slide, id)!;
  const box = objectBox(o, ctx.view.objectSize(id)?.h);
  return {
    update(p, mods) {
      const rotation = rotationAt(box, stageAt(ctx, p, [box.x, box.y + 1]), mods.shift ? ANGLE_STEP : undefined);
      ctx.store.dispatch(updateObject(ctx.slide.id, id, { rotation }, '旋转', 'rotate'));
    },
    end: () => ctx.store.sealHistory(),
  };
}

/** 拖线头时，离元素边的中点这么近（像素）就接在那条边上；在元素里面其他地方接上以后自动选边 */
const CONNECT_SIDE_PX = 14;
/** 离元素的边这么近（像素）也算对准了这个元素 */
const CONNECT_NEAR_PX = 10;

/**
 * 拖线头时鼠标对准的元素：从上层往下找第一个能接的、没隐藏的元素。
 * 靠近某条边的中点时接在那条边上，否则在元素里面就接上并自动选边。
 */
function connectTarget(ctx: GestureContext, lineId: string, p: Vec2): LineAttachment | null {
  const unit = ctx.view.stagePoint([0, 0]), unit2 = ctx.view.stagePoint([1, 0]);
  // 画面上 1 像素相当于多少舞台单位（按画面中间的比例估算）
  const perPx = unit && unit2 ? Math.abs(unit2[0] - unit[0]) / ctx.px.w : 0.01;
  const objects = [...(ctx.slide.objects ?? [])].reverse();
  for (const o of objects) {
    if (o.id === lineId || o.hidden || !canConnect(o)) continue;
    const box = objectBox(o);
    const side = nearestSide(box, p);
    if (side.distance <= CONNECT_SIDE_PX * perPx) return { id: o.id, side: side.side };
    const [lx, ly] = toLocal(box, p);
    const near = CONNECT_NEAR_PX * perPx;
    if (Math.abs(lx) <= box.w / 2 + near && Math.abs(ly) <= box.h / 2 + near) return { id: o.id, side: 'auto' };
  }
  return null;
}

/**
 * 拖线条的一个端点（0 = 起点，1 = 终点），另一端不动。拖到别的元素上就接上（成为连接线，之后跟着元素走），
 * 拖到空白处断开；按住 Alt 不接。
 */
export function lineEndGesture(ctx: GestureContext, id: string, end: 0 | 1): Gesture {
  const o = findObject(ctx.slide, id)!;
  const ends = lineEnds(o);
  const fixed = ends[1 - end];
  const key = end === 0 ? 'from' : 'to';
  return {
    update(p, mods) {
      const pointer = stageAt(ctx, p, ends[end]);
      const target = mods.alt ? null : connectTarget(ctx, id, pointer);
      if (target) {
        // 接上：位置由连接线的规则算（见 core/objects/connector.ts）
        ctx.store.dispatch(updateObject(ctx.slide.id, id, { [key]: target }, '连接线条', 'line-end'));
        return { connect: { ref: objectRef(target.id), side: target.side } };
      }
      const step = mods.shift ? ANGLE_STEP : undefined;
      // 从不动的一端量到鼠标；拖的是起点时方向正好反过来，角度转回 180°。另一端如果接着元素，就从它现在的位置量
      const current = findObject(findSlide(ctx.store.getState().doc, ctx.slide.id) ?? ctx.slide, id);
      const anchor = current?.kind === 'line' && current[end === 0 ? 'to' : 'from'] ? lineEnds(current)[1 - end] : fixed;
      const l = lineFromEnds(anchor, pointer, step);
      const rotation = end === 1 ? l.rotation : l.rotation + 180;
      ctx.store.dispatch(updateObject(ctx.slide.id, id, { x: l.x, y: l.y, w: l.w, rotation, [key]: undefined }, '调整线条', 'line-end'));
      return { connect: null };
    },
    end: () => ctx.store.sealHistory(),
  };
}

/** 多个自由元素一起选中时，拖外接框的角整体缩放（字号、线宽、圆角一起缩放） */
export function groupScaleGesture(ctx: GestureContext, ids: readonly string[], handle: Handle): Gesture {
  const objects = ids.map((id) => findObject(ctx.slide, id)).filter((o): o is SlideObject => !!o && !o.locked);
  const bounds = boundsOf(objects.flatMap((o) => boxCorners(objectBox(o, ctx.view.objectSize(o.id)?.h))));
  return {
    update(p) {
      const { origin, k } = groupScale(bounds, handle, stageAt(ctx, p, [bounds.x, bounds.y]));
      ctx.store.dispatch(replaceObjects(ctx.slide.id, objects.map((o) => scaleObject(o, k, origin)), '缩放', 'group-scale'));
    },
    end: () => ctx.store.sealHistory(),
  };
}

/** 效果元素拖角缩放：倍数 = 鼠标到元素中心的距离之比（按像素算，横竖比例一致） */
export function elementScaleGesture(ctx: GestureContext, key: string, start: ScreenPoint): Gesture {
  const r = ctx.view.itemRect(key);
  const center: ScreenPoint = r ? [r.x + r.w / 2, r.y + r.h / 2] : start;
  const scale0 = resolveLayout(ctx.slide.elements?.[key]).scale;
  const dist = (q: ScreenPoint) => Math.hypot((q[0] - center[0]) * ctx.px.w, (q[1] - center[1]) * ctx.px.h);
  const r0 = dist(start);
  return {
    update(p) {
      if (r0 < 1) return;
      ctx.store.dispatch(setElementLayout(ctx.slide.id, key, { scale: scale0 * (dist(p) / r0) }, '缩放元素'));
    },
    end: () => ctx.store.sealHistory(),
  };
}

/**
 * 在空白处拖出选框：完全落在框里的东西被选中。按住 Shift 时加到原来的选择里。
 * 选择不进撤销历史，所以不需要 sealHistory。
 */
export function marqueeGesture(ctx: GestureContext, start: ScreenPoint, base: readonly string[]): Gesture {
  const rects = ctx.view.itemRefs().map((ref) => [ref, ctx.view.itemRect(ref)] as const);
  let started = false;
  return {
    update(p) {
      if (!started && !passedThreshold(ctx, start, p)) return;
      started = true;
      const m: ScreenRect = { x: Math.min(start[0], p[0]), y: Math.min(start[1], p[1]), w: Math.abs(p[0] - start[0]), h: Math.abs(p[1] - start[1]) };
      const inside = rects.filter(([, r]) => r && r.x >= m.x && r.y >= m.y && r.x + r.w <= m.x + m.w && r.y + r.h <= m.y + m.h).map(([ref]) => ref);
      ctx.store.setSelection([...base, ...inside]);
      return { marquee: m };
    },
    end() {},
  };
}
