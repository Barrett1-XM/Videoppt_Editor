import { useState, type PointerEvent as ReactPointerEvent } from 'react';
import type { Guide } from '../../core/model/types';
import { addGuide, moveGuide, removeGuide } from '../../core/commands';
import { guideToScreen, screenToGuide, type FrameSize } from '../../core/layout';
import type { EditorStore } from '../../core/store/EditorStore';

/**
 * 参考线：画在画面上的虚线，拖动改位置，拖出画面删掉，双击也能删掉。从标尺上拖出来的新参考线也在这里画。
 * 拖动时靠近画面中线会吸附过去，位置按整数像素（1920 宽的成片）取整，旁边显示位置。
 */

/** 离中线这么近（屏幕像素）就吸到中线上 */
const CENTER_SNAP_PX = 6;

/** 正在拖的参考线：哪个方向、在画面上的位置（0～1）、拖的是哪一条（新拖出来的没有 id） */
export interface GuideDrag {
  axis: Guide['axis'];
  v: number;
  id?: string;
  /** 已经拖出画面：松手就删掉（新的就不加） */
  outside: boolean;
}

export interface GuideDragApi {
  drag: GuideDrag | null;
  /** 开始拖一条参考线（id 为空 = 从标尺拖出一条新的） */
  start: (axis: Guide['axis'], e: ReactPointerEvent, id?: string) => void;
}

/**
 * 拖参考线的状态和过程。stage() 返回画面元素（量它的位置），units 是画面的像素单位大小（取整用）。
 * 拖动中只画预览，松手时才改文档，一次拖动一步撤销。
 */
export function useGuideDrag(store: EditorStore, stage: () => HTMLElement | null, frame: FrameSize, units: { w: number; h: number }): GuideDragApi {
  const [drag, setDrag] = useState<GuideDrag | null>(null);

  const start = (axis: Guide['axis'], e: ReactPointerEvent, id?: string) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const at = (ev: PointerEvent | ReactPointerEvent): GuideDrag | null => {
      const el = stage();
      if (!el) return null;
      const b = el.getBoundingClientRect();
      const len = axis === 'x' ? b.width : b.height;
      let v = axis === 'x' ? (ev.clientX - b.left) / b.width : (ev.clientY - b.top) / b.height;
      const outside = v < 0 || v > 1;
      if (Math.abs(v - 0.5) * len <= CENTER_SNAP_PX) v = 0.5;
      else {
        const total = axis === 'x' ? units.w : units.h;
        v = Math.round(v * total) / total;
      }
      return { axis, v, id, outside };
    };
    let last = at(e);
    setDrag(last);
    const move = (ev: PointerEvent) => { last = at(ev); setDrag(last); };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      setDrag(null);
      if (!last) return;
      const pos = screenToGuide(axis, last.v, frame);
      if (id) store.dispatch(last.outside ? removeGuide(id) : moveGuide(id, pos));
      else if (!last.outside) store.dispatch(addGuide(axis, pos));
      store.sealHistory();
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  };

  return { drag, start };
}

const pct = (v: number) => `${v * 100}%`;

export function GuideLayer({ guides, frame, units, api, onRemove }: {
  guides: readonly Guide[];
  frame: FrameSize;
  units: { w: number; h: number };
  api: GuideDragApi;
  onRemove: (id: string) => void;
}) {
  const { drag } = api;
  return (
    <div className="guide-layer">
      {guides.filter((g) => g.id !== drag?.id).map((g) => {
        const v = guideToScreen(g, frame);
        return (
          <div key={g.id} className={'guide-line ' + (g.axis === 'x' ? 'v' : 'h')} style={g.axis === 'x' ? { left: pct(v) } : { top: pct(v) }}
            title="拖动改位置，拖出画面或双击删除" onPointerDown={(e) => api.start(g.axis, e, g.id)} onDoubleClick={() => onRemove(g.id)} />
        );
      })}
      {drag && !drag.outside && (
        <div className={'guide-line dragging ' + (drag.axis === 'x' ? 'v' : 'h')} style={drag.axis === 'x' ? { left: pct(drag.v) } : { top: pct(drag.v) }}>
          <span className="guide-pos">{Math.round(drag.v * (drag.axis === 'x' ? units.w : units.h))}</span>
        </div>
      )}
    </div>
  );
}

/** 网格：画在画面上的细线，从画面中心往两边排开（和吸附用的网格线一致，见 core/layout/guides） */
export function GridLayer({ step, size }: { step: number; size: { w: number; h: number } }) {
  if (!(step > 3)) return null;
  const off = (len: number) => `${((len / 2) % step) - 0.5}px`;
  return <div className="grid-layer" style={{ backgroundSize: `${step}px ${step}px`, backgroundPosition: `${off(size.w)} ${off(size.h)}` }} />;
}
