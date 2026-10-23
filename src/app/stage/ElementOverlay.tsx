import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import type { Engine, ScreenPoint, ScreenRect } from '../../engine';
import type { Slide } from '../../core/model/types';
import { EffectCatalog } from '../../core/effects/catalog';
import { setElementLayout } from '../../core/commands';
import { collectTargets, resolveLayout, snapRect, type ResolvedLayout, type SnapTargets } from '../../core/layout';
import { useEditor, useEditorStore } from '../state/EditorContext';

/** Stage 提供给覆盖层的能力 */
export interface StageControls {
  engine(): Engine | undefined;
  /** 如果正在播放：暂停，停到这一页的定格帧并立即画出来 */
  freezeForEditing(): void;
  /** 订阅"画完一帧"，返回取消订阅的函数 */
  onFrame(listener: () => void): () => void;
}

/** 鼠标移动超过这么多像素才算拖动，否则只是点选 */
const DRAG_START_PX = 3;
/** 离参考线这么多像素以内会吸附 */
const SNAP_PX = 6;
const CORNERS = ['nw', 'ne', 'sw', 'se'] as const;
/** 元素离画面顶边太近时，名字标签放到框下面，免得被裁掉 */
const LABEL_ROOM = 0.06;

type Drag =
  | { mode: 'move'; key: string; start: ScreenPoint; startRect: ScreenRect; layout: ResolvedLayout; targets: SnapTargets; moved: boolean }
  | { mode: 'scale'; key: string; start: ScreenPoint; center: ScreenPoint; layout: ResolvedLayout };

const pct = (v: number) => `${v * 100}%`;
const boxStyle = (r: ScreenRect) => ({ left: pct(r.x), top: pct(r.y), width: pct(r.w), height: pct(r.h) });

const sameRect = (a: ScreenRect | undefined, b: ScreenRect | undefined) =>
  a === b || (!!a && !!b && Math.abs(a.x - b.x) < 1e-4 && Math.abs(a.y - b.y) < 1e-4 && Math.abs(a.w - b.w) < 1e-4 && Math.abs(a.h - b.h) < 1e-4);

function sameRects(a: Record<string, ScreenRect>, b: Record<string, ScreenRect>) {
  const ka = Object.keys(a), kb = Object.keys(b);
  return ka.length === kb.length && ka.every((k) => sameRect(a[k], b[k]));
}

/**
 * 画布上的元素编辑层：悬停高亮、点选、拖动（带吸附参考线）、拖四角缩放。
 * 所有修改都通过命令进入文档，所以可以撤销；一次拖动只算一步。
 */
export function ElementOverlay({ slide, controls, paused }: { slide: Slide; controls: StageControls; paused: boolean }) {
  const store = useEditorStore();
  const selected = useEditor((s) => s.selectedElement);
  const ref = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const [rects, setRects] = useState<Record<string, ScreenRect>>({});
  const [guides, setGuides] = useState<SnapTargets | null>(null);
  const labels = Object.fromEntries(EffectCatalog.require(slide.effect).elements.map((e) => [e.key, e.label]));

  // 选中、悬停的元素随画面（动画、拖动）实时更新位置
  useEffect(() => controls.onFrame(() => {
    const engine = controls.engine();
    if (!engine) return;
    const next: Record<string, ScreenRect> = {};
    for (const key of [selected, hover]) {
      const r = key && engine.view.elementRect(key);
      if (key && r) next[key] = r;
    }
    setRects((prev) => (sameRects(prev, next) ? prev : next));
  }), [controls, selected, hover]);

  useEffect(() => setHover(null), [slide.id]);

  const toPoint = (e: { clientX: number; clientY: number }): ScreenPoint => {
    const b = ref.current!.getBoundingClientRect();
    return [(e.clientX - b.left) / b.width, (e.clientY - b.top) / b.height];
  };

  const layoutOf = (key: string) => resolveLayout(slide.elements?.[key]);

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    controls.freezeForEditing();
    const engine = controls.engine();
    if (!engine?.ready) return;
    const p = toPoint(e);
    const key = engine.view.pickElement(p);
    store.selectElement(key);
    setHover(null);
    const rect = key && engine.view.elementRect(key);
    if (!key || !rect) return;
    const others = engine.view.elementKeys().filter((k) => k !== key).map((k) => engine.view.elementRect(k)).filter((r): r is ScreenRect => !!r);
    drag.current = { mode: 'move', key, start: p, startRect: rect, layout: layoutOf(key), targets: collectTargets(others), moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onHandleDown = (e: ReactPointerEvent<HTMLSpanElement>, key: string) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    const r = rects[key];
    if (!r) return;
    drag.current = { mode: 'scale', key, start: toPoint(e), center: [r.x + r.w / 2, r.y + r.h / 2], layout: layoutOf(key) };
    ref.current!.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const engine = controls.engine();
    if (!engine?.ready) return;
    const p = toPoint(e);
    const d = drag.current;
    if (!d) {
      if (paused) setHover(engine.view.pickElement(p));
      return;
    }
    const box = ref.current!.getBoundingClientRect();
    if (d.mode === 'move') {
      let dx = p[0] - d.start[0], dy = p[1] - d.start[1];
      if (!d.moved && Math.hypot(dx * box.width, dy * box.height) < DRAG_START_PX) return;
      d.moved = true;
      let shown: SnapTargets | null = null;
      if (!e.altKey) {
        const moved = { ...d.startRect, x: d.startRect.x + dx, y: d.startRect.y + dy };
        const snap = snapRect(moved, d.targets, { x: SNAP_PX / box.width, y: SNAP_PX / box.height });
        dx += snap.dx;
        dy += snap.dy;
        shown = snap.guides;
      }
      setGuides(shown);
      // 屏幕上的位移换算成元素平面上的位移：镜头有透视、有倾斜时元素也能紧跟鼠标
      const [wx, wy] = engine.view.elementDragDelta(d.key, d.start, [d.start[0] + dx, d.start[1] + dy]);
      store.dispatch(setElementLayout(slide.id, d.key, { dx: d.layout.dx + wx, dy: d.layout.dy + wy }, '移动元素'));
    } else {
      // 缩放倍数 = 鼠标到元素中心的距离之比（按像素算，横竖比例一致）
      const dist = (q: ScreenPoint) => Math.hypot((q[0] - d.center[0]) * box.width, (q[1] - d.center[1]) * box.height);
      const r0 = dist(d.start);
      if (r0 < 1) return;
      store.dispatch(setElementLayout(slide.id, d.key, { scale: d.layout.scale * (dist(p) / r0) }, '缩放元素'));
    }
  };

  const endDrag = () => {
    if (!drag.current) return;
    drag.current = null;
    setGuides(null);
    store.sealHistory();
  };

  const hoverRect = hover && hover !== selected ? rects[hover] : undefined;
  const selectedRect = selected ? rects[selected] : undefined;

  return (
    <div
      ref={ref}
      className={'element-overlay' + (paused ? ' editing' : '') + (hover ? ' over-element' : '')}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onPointerLeave={() => setHover(null)}
    >
      {hoverRect && <div className="el-box hover" style={boxStyle(hoverRect)} />}
      {selected && selectedRect && (
        <div className={'el-box selected' + (selectedRect.y < LABEL_ROOM ? ' label-below' : '')} style={boxStyle(selectedRect)}>
          <span className="el-label">{labels[selected]}</span>
          {CORNERS.map((c) => (
            <span key={c} className={`el-handle ${c}`} onPointerDown={(e) => onHandleDown(e, selected)} title="拖动缩放" />
          ))}
        </div>
      )}
      {guides?.x.map((x) => <div key={`x${x}`} className="el-guide v" style={{ left: pct(x) }} />)}
      {guides?.y.map((y) => <div key={`y${y}`} className="el-guide h" style={{ top: pct(y) }} />)}
    </div>
  );
}
