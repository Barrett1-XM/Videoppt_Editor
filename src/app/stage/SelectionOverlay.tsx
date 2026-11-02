import { useEffect, useRef, useState, type CSSProperties, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from 'react';
import type { ScreenPoint, SlideView } from '../../engine';
import type { Slide } from '../../core/model/types';
import { findSlide } from '../../core/model/queries';
import { CORNER_HANDLES, EDGE_HANDLES, expandGroups, isCorner, objectIdOf, objectOfRef, objectRef, slideItems, type Handle } from '../../core/objects';
import { useEditor, useEditorStore } from '../state/EditorContext';
import { textEditing, useTextEditing } from '../state/textEditing';
import { useElementSize } from '../ui/useElementSize';
import { ContextMenu } from '../ui/ContextMenu';
import type { StageControls } from './controls';
import { frameOf, handlePoint, polygonPoints, resizeCursor, rotateHandlePoint, unionFrame, type Frame, type Px } from './frame';
import {
  DRAG_START_PX, elementScaleGesture, groupScaleGesture, lineEndGesture, marqueeGesture, moveGesture, resizeGesture, rotateGesture,
  type Gesture, type GestureContext, type GestureFeedback, type Modifiers,
} from './gestures';
import { stageMenu } from './stageMenu';
import { ObjectTextEditor } from './richtext/ObjectTextEditor';

/**
 * 画布上的编辑层：悬停高亮、点选（Shift 加选）、框选、拖动（带吸附参考线和等距提示）、拖手柄改大小、旋转、
 * 拖线条端点、多选整体缩放、双击直接打字、右键菜单。效果元素和自由元素用同一套操作（引用见 core/objects/items.ts）。
 *
 * 组合和 PowerPoint 一样：点一下选中整组，再点组里的一个（不拖动）就进入组合、只选它；点组合外面退出。
 *
 * 手势的规则在 gestures.ts，这里只负责把鼠标事件交给手势、把选择画出来。所有修改都是命令，可以撤销。
 */

/** 一个手柄做什么 */
type HandleSpec =
  | { kind: 'resize'; handle: Handle }
  | { kind: 'rotate' }
  | { kind: 'line-end'; end: 0 | 1 }
  | { kind: 'element-scale'; handle: Handle }
  | { kind: 'group-scale'; handle: Handle };

/** 旋转手柄离框上边的距离（像素） */
const ROTATE_OFFSET = 24;
/** 边比这短（像素）时不显示这条边中间的手柄，免得手柄挤在一起 */
const MIN_EDGE_PX = 36;
/** 元素离画面顶边太近时，名字标签放到框下面，免得被裁掉 */
const LABEL_ROOM_PX = 28;

type CornerMap = Record<string, ScreenPoint[]>;

const sameCorners = (a: CornerMap, b: CornerMap) => {
  const ka = Object.keys(a), kb = Object.keys(b);
  return ka.length === kb.length && ka.every((k) => b[k] && a[k].every((p, i) => Math.abs(p[0] - b[k][i][0]) < 1e-5 && Math.abs(p[1] - b[k][i][1]) < 1e-5));
};

/** 单选时显示哪些手柄 */
function singleHandles(slide: Slide, ref: string, frame: Frame): HandleSpec[] {
  const o = objectOfRef(slide, ref);
  if (!o) return CORNER_HANDLES.map((handle) => ({ kind: 'element-scale', handle }));
  if (o.locked) return [];
  if (o.kind === 'line') return [{ kind: 'line-end', end: 0 }, { kind: 'line-end', end: 1 }];
  const edges = EDGE_HANDLES.filter((h) => (h === 'n' || h === 's' ? frame.w : frame.h) >= MIN_EDGE_PX);
  return [...CORNER_HANDLES.map((handle) => ({ kind: 'resize', handle }) as const), ...edges.map((handle) => ({ kind: 'resize', handle }) as const), { kind: 'rotate' }];
}

function handlePosition(frame: Frame, spec: HandleSpec): Px {
  switch (spec.kind) {
    case 'rotate': return rotateHandlePoint(frame, ROTATE_OFFSET);
    case 'line-end': return handlePoint(frame, spec.end === 0 ? 'w' : 'e');
    default: return handlePoint(frame, spec.handle);
  }
}

function handleClass(spec: HandleSpec): string {
  switch (spec.kind) {
    case 'rotate': return 'rotate';
    case 'line-end': return 'end';
    default: return isCorner(spec.handle) ? 'corner' : `edge ${spec.handle === 'n' || spec.handle === 's' ? 'h' : 'v'}`;
  }
}

function handleCursor(frame: Frame, spec: HandleSpec): string {
  switch (spec.kind) {
    case 'rotate': return 'grab';
    case 'line-end': return 'crosshair';
    default: return resizeCursor(frame, spec.handle);
  }
}

const pct = (v: number) => `${v * 100}%`;
const modifiers = (e: { shiftKey: boolean; altKey: boolean }): Modifiers => ({ shift: e.shiftKey, alt: e.altKey });

export function SelectionOverlay({ slide, controls, paused }: { slide: Slide; controls: StageControls; paused: boolean }) {
  const store = useEditorStore();
  const selection = useEditor((s) => s.selection);
  const openGroup = useEditor((s) => s.openGroup);
  const editing = useTextEditing();
  const ref = useRef<HTMLDivElement>(null);
  const size = useElementSize(ref);
  const gesture = useRef<Gesture | null>(null);
  /** 在多选里按下其中一个、没拖动就松手：只留下它（和常见设计软件一致）；group 有值时同时进入这个组合 */
  const collapse = useRef<{ ref: string; start: ScreenPoint; group: string | null } | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const [corners, setCorners] = useState<CornerMap>({});
  const [feedback, setFeedback] = useState<GestureFeedback>({});
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);

  const editingRef = editing && objectOfRef(slide, objectRef(editing.id)) ? objectRef(editing.id) : null;
  const groupMembers = openGroup ? (slide.objects ?? []).filter((o) => o.group === openGroup).map((o) => objectRef(o.id)) : [];
  const tracked = [...new Set([...selection, ...groupMembers, ...(hover ? [hover] : []), ...(editingRef ? [editingRef] : [])])];
  const trackedKey = tracked.join('|');

  // 选择框随画面（动画、拖动、改大小）实时更新；选择变了马上量一次（暂停时画面不一定重画）
  useEffect(() => {
    const measure = () => {
      const v = readyView();
      if (!v) return;
      const next: CornerMap = {};
      for (const r of tracked) {
        const c = v.itemCorners(r);
        if (c) next[r] = c;
      }
      setCorners((prev) => (sameCorners(prev, next) ? prev : next));
    };
    measure();
    return controls.onFrame(measure);
  }, [controls, trackedKey]);

  // 换页时收起悬停、菜单，结束直接打字
  useEffect(() => {
    setHover(null);
    setMenu(null);
    textEditing.stop();
  }, [slide.id]);

  // 直接打字时画面里先不画这个元素（输入框盖在它的位置上）
  useEffect(() => {
    const engine = controls.engine();
    engine?.view.suppressObject(editingRef ? editing!.id : null);
    controls.invalidate();
    return () => { engine?.view.suppressObject(null); controls.invalidate(); };
  }, [controls, editingRef]);

  function readyView(): SlideView | undefined {
    const e = controls.engine();
    return e?.ready ? e.view : undefined;
  }

  const currentSlide = () => findSlide(store.getState().doc, slide.id) ?? slide;
  const groupOf = (ref: string) => objectOfRef(currentSlide(), ref)?.group ?? null;

  const toPoint = (e: { clientX: number; clientY: number }): ScreenPoint => {
    const b = ref.current!.getBoundingClientRect();
    return [(e.clientX - b.left) / b.width, (e.clientY - b.top) / b.height];
  };

  const context = (view: SlideView): GestureContext => ({ store, slide: currentSlide(), view, px: size });

  const begin = (g: Gesture, e: ReactPointerEvent) => {
    gesture.current = g;
    ref.current!.setPointerCapture(e.pointerId);
  };

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    setMenu(null);
    controls.freezeForEditing();
    const view = readyView();
    if (!view) return;
    const p = toPoint(e);
    const hit = view.pickItem(p);
    const { selection: sel, openGroup: open } = store.getState();
    setHover(null);
    if (!hit) {
      if (!e.shiftKey) store.setSelection([]);
      begin(marqueeGesture(context(view), p, e.shiftKey ? sel : []), e);
      return;
    }
    const group = groupOf(hit);
    const inOpen = !!open && group === open;
    if (e.shiftKey) {
      // Shift 点选：加选或取消。进入了组合时按单个元素，否则组合整组进出
      if (inOpen) return store.setSelection(sel.includes(hit) ? sel.filter((r) => r !== hit) : [...sel, hit], open);
      const members = expandGroups(currentSlide(), [hit]);
      store.setSelection(sel.includes(hit) ? sel.filter((r) => !members.includes(r)) : [...sel, ...members]);
      return;
    }
    if (sel.includes(hit)) {
      // 整组选中时再点组里的一个：松手时进入组合（拖动则整组一起移动）
      const enters = !!group && !inOpen && sel.every((r) => groupOf(r) === group);
      if (sel.length > 1) collapse.current = { ref: hit, start: p, group: enters || inOpen ? group : null };
    } else {
      store.setSelection([hit], inOpen ? open : null);
    }
    begin(moveGesture(context(view), store.getState().selection, p), e);
  };

  const onHandleDown = (e: ReactPointerEvent, spec: HandleSpec) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    const view = readyView();
    if (!view) return;
    const ctx = context(view);
    const id = selection.length === 1 ? objectIdOf(selection[0]) : null;
    switch (spec.kind) {
      case 'resize': if (id) begin(resizeGesture(ctx, id, spec.handle), e); break;
      case 'rotate': if (id) begin(rotateGesture(ctx, id), e); break;
      case 'line-end': if (id) begin(lineEndGesture(ctx, id, spec.end), e); break;
      case 'element-scale': begin(elementScaleGesture(ctx, selection[0], toPoint(e)), e); break;
      case 'group-scale': begin(groupScaleGesture(ctx, selection.map(objectIdOf).filter((x): x is string => !!x), spec.handle), e); break;
    }
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const p = toPoint(e);
    const g = gesture.current;
    if (g) {
      const c = collapse.current;
      if (c && Math.hypot((p[0] - c.start[0]) * size.w, (p[1] - c.start[1]) * size.h) >= DRAG_START_PX) collapse.current = null;
      setFeedback(g.update(p, modifiers(e)) ?? {});
      return;
    }
    if (paused) setHover(readyView()?.pickItem(p) ?? null);
  };

  const endGesture = () => {
    if (!gesture.current) return;
    gesture.current.end();
    gesture.current = null;
    setFeedback({});
    if (collapse.current) store.setSelection([collapse.current.ref], collapse.current.group);
    collapse.current = null;
  };

  const onDoubleClick = (e: ReactMouseEvent<HTMLDivElement>) => {
    const hit = readyView()?.pickItem(toPoint(e));
    const o = hit ? objectOfRef(currentSlide(), hit) : undefined;
    if (!hit || !o || o.locked || (o.kind !== 'text' && o.kind !== 'shape')) return;
    // 双击组合里的文字直接改它，同时进入组合
    store.setSelection([hit], o.group ?? null);
    textEditing.start(o.id);
  };

  const onContextMenu = (e: ReactMouseEvent<HTMLDivElement>) => {
    e.preventDefault();
    controls.freezeForEditing();
    const hit = readyView()?.pickItem(toPoint(e));
    const { selection: sel, openGroup: open } = store.getState();
    if (!hit) store.setSelection([]);
    else if (!sel.includes(hit)) store.setSelection([hit], open && groupOf(hit) === open ? open : null);
    setMenu({ x: e.clientX, y: e.clientY });
  };

  // ---- 画选择 ----
  const frames: Record<string, Frame> = {};
  if (size.w) for (const [r, c] of Object.entries(corners)) frames[r] = frameOf(c, size);
  const shown = selection.filter((r) => frames[r] && r !== editingRef);
  const single = selection.length === 1 && shown.length === 1 ? shown[0] : null;
  const singleFrame = single ? frames[single] : null;
  const objectsOnly = selection.every((r) => objectIdOf(r));
  const unlocked = selection.some((r) => objectIdOf(r) && !objectOfRef(slide, r)?.locked);
  const groupFrame = shown.length > 1 ? unionFrame(shown.map((r) => frames[r])) : null;
  const openMembers = groupMembers.filter((r) => frames[r]);
  const openFrame = openMembers.length ? unionFrame(openMembers.map((r) => frames[r])) : null;

  let handles: { frame: Frame; specs: HandleSpec[] } | null = null;
  if (singleFrame && single) handles = { frame: singleFrame, specs: singleHandles(slide, single, singleFrame) };
  else if (groupFrame && objectsOnly && unlocked) handles = { frame: groupFrame, specs: CORNER_HANDLES.map((handle) => ({ kind: 'group-scale', handle })) };

  const label = single && !objectIdOf(single) ? slideItems(slide).find((i) => i.ref === single)?.label : undefined;
  const hoverFrame = hover && !selection.includes(hover) ? frames[hover] : undefined;
  const rotateSpec = handles?.specs.some((s) => s.kind === 'rotate');
  const editingObject = editingRef ? objectOfRef(slide, editingRef) : undefined;

  return (
    <div
      ref={ref}
      className={'selection-overlay' + (paused ? ' editing' : '') + (hover ? ' over-item' : '')}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endGesture}
      onPointerCancel={endGesture}
      onPointerLeave={() => setHover(null)}
      onDoubleClick={onDoubleClick}
      onContextMenu={onContextMenu}
    >
      <svg className="sel-lines" width={size.w} height={size.h} aria-hidden="true">
        {hoverFrame && <polygon className="sel-outline hover" points={polygonPoints(hoverFrame)} />}
        {shown.map((r) => (
          <polygon key={r} className={'sel-outline' + (objectOfRef(slide, r)?.locked ? ' locked' : '') + (shown.length > 1 ? ' member' : '')}
            points={polygonPoints(frames[r])} />
        ))}
        {groupFrame && <polygon className="sel-outline group" points={polygonPoints(groupFrame)} />}
        {openFrame && <polygon className="sel-outline open-group" points={polygonPoints(openFrame)} />}
        {handles && rotateSpec && (() => {
          const a = handlePoint(handles.frame, 'n'), b = rotateHandlePoint(handles.frame, ROTATE_OFFSET);
          return <line className="sel-stem" x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} />;
        })()}
      </svg>

      {label && singleFrame && <span className="sel-label" style={labelPosition(singleFrame)}>{label}</span>}

      {handles?.specs.map((spec, i) => {
        const [x, y] = handlePosition(handles!.frame, spec);
        return (
          <span key={i} className={'sel-handle ' + handleClass(spec)} onPointerDown={(e) => onHandleDown(e, spec)}
            style={{ left: x, top: y, cursor: handleCursor(handles!.frame, spec), transform: `translate(-50%, -50%) rotate(${handles!.frame.angle}rad)` }} />
        );
      })}

      {feedback.guides?.x.map((x) => <div key={`x${x}`} className="sel-guide v" style={{ left: pct(x) }} />)}
      {feedback.guides?.y.map((y) => <div key={`y${y}`} className="sel-guide h" style={{ top: pct(y) }} />)}
      {feedback.spacing?.flatMap((hint, i) => hint.gaps.map((g, j) => (
        <div key={`s${i}-${j}`} className={'sel-spacing ' + hint.axis}
          style={hint.axis === 'x'
            ? { left: pct(g.from), width: pct(g.to - g.from), top: pct(g.at) }
            : { top: pct(g.from), height: pct(g.to - g.from), left: pct(g.at) }} />
      )))}
      {feedback.marquee && (
        <div className="sel-marquee" style={{ left: pct(feedback.marquee.x), top: pct(feedback.marquee.y), width: pct(feedback.marquee.w), height: pct(feedback.marquee.h) }} />
      )}

      {editing && editingObject && (editingObject.kind === 'text' || editingObject.kind === 'shape') && frames[editingRef!] && (
        <ObjectTextEditor key={editing.id} slide={slide} object={editingObject} frame={frames[editingRef!]} selectAll={editing.selectAll} />
      )}

      {menu && <ContextMenu x={menu.x} y={menu.y} entries={stageMenu(store, currentSlide(), store.getState().selection)} onClose={() => setMenu(null)} />}
    </div>
  );
}

/** 名字标签放在框的左上角上方；框太靠近画面顶边时放到框下面，免得被裁掉 */
function labelPosition(f: Frame): CSSProperties {
  const xs = f.corners.map((p) => p[0]), ys = f.corners.map((p) => p[1]);
  const top = Math.min(...ys);
  return top < LABEL_ROOM_PX
    ? { left: Math.min(...xs), top: Math.max(...ys) + 4 }
    : { left: Math.min(...xs), top: top - 4, transform: 'translateY(-100%)' };
}
