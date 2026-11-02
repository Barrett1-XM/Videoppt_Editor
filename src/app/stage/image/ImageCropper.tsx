import type { CSSProperties, PointerEvent as ReactPointerEvent, WheelEvent as ReactWheelEvent } from 'react';
import type { ImageObject } from '../../../core/model/types';
import { CORNER_HANDLES, EDGE_HANDLES, IMAGE_ZOOM_MAX, imagePlacement, isCenterCrop, type Handle, type Size } from '../../../core/objects';
import { Icon } from '../../ui/Icon';
import { resizeCursor, type Frame } from '../frame';

/**
 * 画布上的裁剪模式：框外面半透明地显示整张图片，看得到裁掉了哪些部分；
 * 拖图片平移，拖框上的手柄裁边，滚轮或下面的滑块放大缩小，双击或点"完成"退出。
 * 这里只画界面，手势规则在 cropGestures.ts，坐标换算在 core/objects/image.ts。
 */
export interface ImageCropperProps {
  image: ImageObject;
  /** 图片框在画布上的样子（像素） */
  frame: Frame;
  /** 图片原始像素大小 */
  nat: Size;
  onPanDown(e: ReactPointerEvent): void;
  onHandleDown(e: ReactPointerEvent, handle: Handle): void;
  onWheel(e: ReactWheelEvent): void;
  onZoom(zoom: number, commit: boolean): void;
  onReset(): void;
  onDone(): void;
}

/** 手柄在框上的位置（0～1，左上角起） */
const HANDLE_AT: Record<Handle, [number, number]> = {
  nw: [0, 0], n: [0.5, 0], ne: [1, 0], e: [1, 0.5], se: [1, 1], s: [0.5, 1], sw: [0, 1], w: [0, 0.5],
};

/** 工具条离框下边的距离（像素） */
const TOOLBAR_GAP = 14;

export function ImageCropper({ image, frame, nat, onPanDown, onHandleDown, onWheel, onZoom, onReset, onDone }: ImageCropperProps) {
  const ppu = frame.w / image.w;
  const p = imagePlacement(image, nat, image.crop);
  // 整张图片相对框左上角的位置（像素，y 向下）
  const ghost = {
    left: frame.w / 2 + (p.x - p.w / 2) * ppu,
    top: frame.h / 2 - (p.y + p.h / 2) * ppu,
    width: p.w * ppu,
    height: p.h * ppu,
  };
  // 半透明的整图只露出框外面的部分（框里面是真正的渲染结果）
  const hole = `M0 0H${ghost.width}V${ghost.height}H0Z M${-ghost.left} ${-ghost.top}h${frame.w}v${frame.h}h${-frame.w}Z`;
  const box: CSSProperties = {
    left: frame.center[0],
    top: frame.center[1],
    width: frame.w,
    height: frame.h,
    transform: `translate(-50%, -50%) rotate(${frame.angle}rad)`,
  };
  const bottom = Math.max(...frame.corners.map((c) => c[1]));
  const zoom = image.crop?.zoom ?? 1;
  const stop = (e: { stopPropagation(): void }) => e.stopPropagation();

  return (
    <>
      <div className="crop-box" style={box} onWheel={onWheel} onDoubleClick={(e) => { stop(e); onDone(); }}>
        <img className="crop-ghost" src={image.src} alt="" draggable={false} onPointerDown={onPanDown}
          style={{ ...ghost, clipPath: `path(evenodd, '${hole}')` }} />
        <div className="crop-window" onPointerDown={onPanDown} />
        {[...CORNER_HANDLES, ...EDGE_HANDLES].map((h) => (
          <span key={h} className={`crop-handle ${h}`} onPointerDown={(e) => onHandleDown(e, h)}
            style={{ left: `${HANDLE_AT[h][0] * 100}%`, top: `${HANDLE_AT[h][1] * 100}%`, cursor: resizeCursor(frame, h) }} />
        ))}
      </div>

      <div className="crop-toolbar" style={{ left: frame.center[0], top: bottom + TOOLBAR_GAP }} onPointerDown={stop} onDoubleClick={stop}>
        <Icon name="zoomOut" size={14} />
        <input type="range" aria-label="放大" min={1} max={IMAGE_ZOOM_MAX} step={0.01} value={zoom}
          onChange={(e) => onZoom(Number(e.target.value), false)} onPointerUp={() => onZoom(zoom, true)} onKeyUp={() => onZoom(zoom, true)} />
        <Icon name="zoomIn" size={14} />
        <button type="button" className="btn small ghost" disabled={isCenterCrop(image.crop)} onClick={onReset}>还原</button>
        <button type="button" className="btn small primary" onClick={onDone}>完成</button>
      </div>
    </>
  );
}
