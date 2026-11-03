import {
  useEffect, useRef, useState, type CSSProperties, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, type WheelEvent as ReactWheelEvent,
} from 'react';
import type { ScreenPoint, SlideView } from '../../engine';
import type { Slide, TableObject } from '../../core/model/types';
import type { TableGrid } from '../../core/objects';
import { findSlide } from '../../core/model/queries';
import {
  CONNECTOR_SIDES, CORNER_HANDLES, EDGE_HANDLES, canCrop, diagramItemAt, expandGroups, isCorner, objectBox, objectIdOf, objectOfRef, objectRef, slideItems, zoomCrop, type Handle,
} from '../../core/objects';
import { updateObject } from '../../core/commands';
import { useEditor, useEditorStore } from '../state/EditorContext';
import { textEditing, useTextEditing } from '../state/textEditing';
import { useElementSize } from '../ui/useElementSize';
import { ContextMenu } from '../ui/ContextMenu';
import type { StageControls } from './controls';
import { frameOf, handlePoint, polygonPoints, resizeCursor, rotateHandlePoint, sideMidpoint, unionFrame, type Frame, type Px } from './frame';
import {
  DRAG_START_PX, elementScaleGesture, groupScaleGesture, lineEndGesture, marqueeGesture, moveGesture, resizeGesture, rotateGesture,
  type Gesture, type GestureContext, type GestureFeedback, type Modifiers,
} from './gestures';
import { stageMenu } from './stageMenu';
import { ObjectTextEditor } from './richtext/ObjectTextEditor';
import { TableCellEditor } from './table/TableCellEditor';
import { TableTools } from './table/TableTools';
import { cellAtScreen } from './table/tableFrame';
import { cellGesture, columnGesture, rowGesture } from './table/tableGestures';
import { editTableCell } from '../actions/table';
import { startImageCrop } from '../actions/image';
import { focusDiagramItem } from '../actions/diagram';
import { tableSelection, useTableSelection } from '../state/tableSelection';
import { chartEditing } from '../state/chartEditing';
import { imageCropping, useImageCropping } from '../state/imageCropping';
import { useImageSize } from '../state/useImageSize';
import { ImageCropper } from './image/ImageCropper';
import { cropHandleGesture, cropPanGesture, cropWheelZoom } from './image/cropGestures';
import { STAGE_TARGETS, deckAspect, framePixels, gridLines, guideTargets, mergeTargets, stageFrame } from '../../core/layout';
import { viewPrefs } from '../state/viewPrefs';
import { formatPainter, useFormatPainter } from '../state/formatPainter';
import { paintFormat } from '../actions/formatPainter';

/**
 * 画布上的编辑层：悬停高亮、点选（Shift 加选）、框选、拖动（带吸附参考线和等距提示）、拖手柄改大小、旋转、
 * 拖线条端点、多选整体缩放、双击直接打字、右键菜单。效果元素和自由元素用同一套操作（引用见 core/objects/items.ts）。
 *
 * 组合和 PowerPoint 一样：点一下选中整组，再点组里的一个（不拖动）就进入组合、只选它；点组合外面退出。
 * 表格选中以后，点格子就编辑那一格、在格子间拖动选中一块格子，拖格子之间的线改列宽行高，拖外框移动（见 table/）。
 * 双击图片进入裁剪模式：拖图片平移、拖框边裁剪、滚轮缩放，点别处或按 Esc 退出（见 image/）。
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
/** 滚轮缩放停下这么久（毫秒）算一步撤销 */
const WHEEL_SEAL_MS = 400;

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
  const cells = useTableSelection();
  const cropping = useImageCropping();
  const painter = useFormatPainter();
  const ref = useRef<HTMLDivElement>(null);
  const size = useElementSize(ref);
  const gesture = useRef<Gesture | null>(null);
  /** 在多选里按下其中一个、没拖动就松手：只留下它（和常见设计软件一致）；group 有值时同时进入这个组合 */
  const collapse = useRef<{ ref: string; start: ScreenPoint; group: string | null } | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const [corners, setCorners] = useState<CornerMap>({});
  /** 跟踪的表格的网格（改列宽、打字换行后表格重画完才知道新的网格） */
  const [grids, setGrids] = useState<Record<string, TableGrid>>({});
  const [feedback, setFeedback] = useState<GestureFeedback>({});
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const wheelSeal = useRef<number>();

  // 正在裁剪的图片：必须还是唯一选中的那个、没锁定、能裁剪，否则退出裁剪模式
  const cropObject = cropping ? objectOfRef(slide, objectRef(cropping)) : undefined;
  const cropImage = cropObject?.kind === 'image' && !cropObject.locked && canCrop(cropObject)
    && selection.length === 1 && selection[0] === objectRef(cropObject.id) ? cropObject : null;
  const cropNat = useImageSize(cropImage?.src ?? '');
  useEffect(() => {
    if (cropping && !cropImage) imageCropping.stop();
  }, [cropping, cropImage]);
  useEffect(() => () => window.clearTimeout(wheelSeal.current), []);

  const editingRef = editing && objectOfRef(slide, objectRef(editing.id)) ? objectRef(editing.id) : null;
  const groupMembers = openGroup ? (slide.objects ?? []).filter((o) => o.group === openGroup).map((o) => objectRef(o.id)) : [];
  // 拖线头时对准的元素也要量位置（画接点提示）
  const connectRef = feedback.connect?.ref;
  const tracked = [...new Set([...selection, ...groupMembers, ...(hover ? [hover] : []), ...(editingRef ? [editingRef] : []), ...(connectRef ? [connectRef] : [])])];
  const trackedKey = tracked.join('|');

  // 选择框随画面（动画、拖动、改大小）实时更新；选择变了马上量一次（暂停时画面不一定重画）
  useEffect(() => {
    const measure = () => {
      const v = readyView();
      if (!v) return;
      const next: CornerMap = {};
      const nextGrids: Record<string, TableGrid> = {};
      for (const r of tracked) {
        const c = v.itemCorners(r);
        if (c) next[r] = c;
        const id = objectIdOf(r);
        const grid = id ? v.objectSize(id)?.grid : undefined;
        if (id && grid) nextGrids[id] = grid;
      }
      setCorners((prev) => (sameCorners(prev, next) ? prev : next));
      setGrids((prev) => (JSON.stringify(prev) === JSON.stringify(nextGrids) ? prev : nextGrids));
    };
    measure();
    return controls.onFrame(measure);
  }, [controls, trackedKey]);

  // 换页时收起悬停、菜单，结束直接打字
  useEffect(() => {
    setHover(null);
    setMenu(null);
    textEditing.stop();
    imageCropping.stop();
  }, [slide.id]);

  // 直接打字时画面里先不画这个元素（输入框盖在它的位置上）；表格只是不画正在编辑的那一格的字
  const editingCell = editingRef ? editing!.cell?.join() : undefined;
  useEffect(() => {
    const engine = controls.engine();
    const redraw = () => controls.invalidate();
    void engine?.view.suppressObject(editingRef ? { id: editing!.id, cell: editing!.cell } : null).then(redraw);
    redraw();
    return () => { void engine?.view.suppressObject(null).then(redraw); redraw(); };
  }, [controls, editingRef, editingCell]);

  // 表格里选中的格子只在这个表格还单独选中时有效
  useEffect(() => {
    if (cells && !(selection.length === 1 && selection[0] === objectRef(cells.id))) tableSelection.clear();
  }, [cells, selection]);

  function readyView(): SlideView | undefined {
    const e = controls.engine();
    return e?.ready ? e.view : undefined;
  }

  const currentSlide = () => findSlide(store.getState().doc, slide.id) ?? slide;
  const groupOf = (ref: string) => objectOfRef(currentSlide(), ref)?.group ?? null;
  const tableAt = (ref: string): TableObject | null => {
    const o = objectOfRef(currentSlide(), ref);
    return o?.kind === 'table' ? o : null;
  };

  const toPoint = (e: { clientX: number; clientY: number }): ScreenPoint => {
    const b = ref.current!.getBoundingClientRect();
    return [(e.clientX - b.left) / b.width, (e.clientY - b.top) / b.height];
  };

  /** 拖动时吸附的线：画面中线和边距，加上显示着的参考线、打开了吸附的网格 */
  const snapBase = () => {
    const { doc } = store.getState();
    const prefs = viewPrefs.get();
    const ratio = deckAspect(doc);
    return mergeTargets(
      STAGE_TARGETS,
      prefs.guides ? guideTargets(doc.guides, stageFrame(ratio)) : { x: [], y: [] },
      prefs.grid && prefs.snapGrid ? gridLines(prefs.gridSize, framePixels(ratio)) : { x: [], y: [] },
    );
  };

  const context = (view: SlideView): GestureContext => ({ store, slide: currentSlide(), view, px: size, snapBase: snapBase() });

  const begin = (g: Gesture, e: ReactPointerEvent) => {
    gesture.current = g;
    ref.current!.setPointerCapture(e.pointerId);
  };

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    setMenu(null);
    imageCropping.stop(); // 裁剪框以外的地方点一下就是"完成"（裁剪框自己的按下不会传到这里）
    controls.freezeForEditing();
    const view = readyView();
    if (!view) return;
    const p = toPoint(e);
    const hit = view.pickItem(p);
    const { selection: sel, openGroup: open } = store.getState();
    setHover(null);
    if (painter) {
      // 拿着格式刷：点到的自由元素刷上格式并选中它；点空白处收起格式刷
      if (hit && objectIdOf(hit)) {
        paintFormat(store, [hit]);
        store.setSelection([hit], groupOf(hit));
      } else formatPainter.stop();
      return;
    }
    if (!hit) {
      if (!e.shiftKey) store.setSelection([]);
      begin(marqueeGesture(context(view), p, e.shiftKey ? sel : []), e);
      return;
    }
    const table = tableAt(hit);
    if (table && !e.shiftKey && sel.length === 1 && sel[0] === hit && !table.locked) {
      // 已经选中的表格：在格子里点就编辑那一格，拖过几格就选中它们
      const grid = view.objectSize(table.id)?.grid;
      const cell = grid && cellAtScreen(view, table, grid, p);
      if (grid && cell) return begin(cellGesture(context(view), table, grid, cell, [e.clientX, e.clientY]), e);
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
    const view = readyView();
    const p = toPoint(e);
    const hit = view?.pickItem(p);
    const o = hit ? objectOfRef(currentSlide(), hit) : undefined;
    if (!view || !hit || !o || o.locked || o.kind === 'line' || o.kind === 'icon') return;
    // 双击组合里的文字直接改它，同时进入组合；双击图表改数据；双击图示里的一项改它的字；双击图片裁剪
    store.setSelection([hit], o.group ?? null);
    if (o.kind === 'chart') return chartEditing.open(o.id);
    if (o.kind === 'diagram') {
      const at = view.stagePoint(p);
      const index = at ? diagramItemAt(o, at) : null;
      return focusDiagramItem(index ?? 0);
    }
    if (o.kind === 'image') return startImageCrop(store, currentSlide().id, o);
    if (o.kind !== 'table') return textEditing.start(o.id);
    const grid = view.objectSize(o.id)?.grid;
    const cell = grid && cellAtScreen(view, o, grid, p);
    if (cell) editTableCell(o, cell, [e.clientX, e.clientY]);
  };

  // ---- 裁剪模式里的操作（规则见 image/cropGestures.ts）----
  const latestCropImage = () => {
    const o = cropImage && objectOfRef(currentSlide(), objectRef(cropImage.id));
    return o?.kind === 'image' ? o : null;
  };
  const onCropPanDown = (e: ReactPointerEvent) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    const view = readyView(), o = latestCropImage();
    if (view && o && cropNat) begin(cropPanGesture(context(view), o, cropNat, toPoint(e)), e);
  };
  const onCropHandleDown = (e: ReactPointerEvent, handle: Handle) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    const view = readyView(), o = latestCropImage();
    if (view && o && cropNat) begin(cropHandleGesture(context(view), o, cropNat, handle), e);
  };
  const onCropWheel = (e: ReactWheelEvent) => {
    const view = readyView(), o = latestCropImage();
    if (!view || !o || !cropNat) return;
    cropWheelZoom(context(view), o, cropNat, toPoint(e), e.deltaY);
    window.clearTimeout(wheelSeal.current);
    wheelSeal.current = window.setTimeout(store.sealHistory, WHEEL_SEAL_MS);
  };
  const onCropZoom = (zoom: number, commit: boolean) => {
    const o = latestCropImage();
    if (!o || !cropNat) return;
    if (commit) return store.sealHistory();
    store.dispatch(updateObject(currentSlide().id, o.id, { crop: zoomCrop(objectBox(o), cropNat, o.crop, zoom) }, '裁剪图片', 'crop-zoom'));
  };
  const onCropReset = () => {
    if (cropImage) store.dispatch(updateObject(currentSlide().id, cropImage.id, { crop: undefined }, '还原裁剪'));
  };

  /** 拖选中表格的外框：移动表格（表格里面的拖动是选格子） */
  const onTableBorderDown = (e: ReactPointerEvent) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    const view = readyView();
    if (view) begin(moveGesture(context(view), store.getState().selection, toPoint(e)), e);
  };

  const onTableLineDown = (table: TableObject, kind: 'col' | 'row', index: number, e: ReactPointerEvent) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    const view = readyView();
    const grid = view?.objectSize(table.id)?.grid;
    if (!view || !grid) return;
    begin((kind === 'col' ? columnGesture : rowGesture)(context(view), table, grid, index), e);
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
  // 正在打字的文本框、形状不画选择框（编辑框就是它）；表格照画（编辑的只是其中一格）
  const editingWhole = editingRef && objectOfRef(slide, editingRef)?.kind !== 'table' ? editingRef : null;
  const croppingRef = cropImage ? objectRef(cropImage.id) : null;
  const shown = selection.filter((r) => frames[r] && r !== editingWhole && r !== croppingRef);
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
  const connectFrame = feedback.connect ? frames[feedback.connect.ref] : undefined;
  const rotateSpec = handles?.specs.some((s) => s.kind === 'rotate');
  const editingObject = editingRef ? objectOfRef(slide, editingRef) : undefined;
  // 选中（或正在编辑）的表格：画格子高亮和列宽行高手柄
  const tableRef = single ?? (editingObject?.kind === 'table' ? editingRef : null);
  const tableObject = tableRef ? objectOfRef(slide, tableRef) : undefined;
  const table = tableObject?.kind === 'table' && !tableObject.locked ? tableObject : null;
  const tableFrame = table && tableRef ? frames[tableRef] : undefined;
  const tableGrid = table ? grids[table.id] : undefined;

  return (
    <div
      ref={ref}
      className={'selection-overlay' + (paused ? ' editing' : '') + (hover ? ' over-item' : '') + (painter ? ' painting' : '')}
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
        {connectFrame && <polygon className="sel-outline connect" points={polygonPoints(connectFrame)} />}
        {openFrame && <polygon className="sel-outline open-group" points={polygonPoints(openFrame)} />}
        {table && tableFrame && <polygon className="sel-move-band" points={polygonPoints(tableFrame)} onPointerDown={onTableBorderDown} />}
        {handles && rotateSpec && (() => {
          const a = handlePoint(handles.frame, 'n'), b = rotateHandlePoint(handles.frame, ROTATE_OFFSET);
          return <line className="sel-stem" x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} />;
        })()}
      </svg>

      {label && singleFrame && <span className="sel-label" style={labelPosition(singleFrame)}>{label}</span>}

      {table && tableFrame && tableGrid && (
        <TableTools table={table} grid={tableGrid} frame={tableFrame} selection={cells}
          onColumnDown={(i, e) => onTableLineDown(table, 'col', i, e)} onRowDown={(r, e) => onTableLineDown(table, 'row', r, e)} />
      )}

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
      {connectFrame && feedback.connect && CONNECTOR_SIDES.map((side) => {
        const [x, y] = sideMidpoint(connectFrame, side);
        return <span key={side} className={'sel-anchor' + (feedback.connect!.side === side ? ' on' : '')} style={{ left: x, top: y }} />;
      })}
      {feedback.marquee && (
        <div className="sel-marquee" style={{ left: pct(feedback.marquee.x), top: pct(feedback.marquee.y), width: pct(feedback.marquee.w), height: pct(feedback.marquee.h) }} />
      )}

      {editing && editingObject && (editingObject.kind === 'text' || editingObject.kind === 'shape') && frames[editingRef!] && (
        <ObjectTextEditor key={editing.id} slide={slide} object={editingObject} frame={frames[editingRef!]} selectAll={editing.selectAll} />
      )}
      {editing?.cell && editingObject?.kind === 'table' && frames[editingRef!] && tableGrid && (
        <TableCellEditor key={`${editing.id}:${editing.cell.join()}`} slide={slide} table={editingObject} cell={editing.cell}
          grid={tableGrid} frame={frames[editingRef!]} caret={editing.caret} />
      )}

      {cropImage && cropNat && croppingRef && frames[croppingRef] && (
        <ImageCropper image={cropImage} frame={frames[croppingRef]} nat={cropNat} onPanDown={onCropPanDown} onHandleDown={onCropHandleDown}
          onWheel={onCropWheel} onZoom={onCropZoom} onReset={onCropReset} onDone={() => imageCropping.stop()} />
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
