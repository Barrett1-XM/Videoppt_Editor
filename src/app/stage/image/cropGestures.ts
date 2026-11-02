import type { ScreenPoint } from '../../../engine';
import type { ImageObject } from '../../../core/model/types';
import { updateObject } from '../../../core/commands';
import { cropResize, objectBox, panCrop, toLocal, zoomCrop, type Handle, type Size, type Vec2 } from '../../../core/objects';
import type { Gesture, GestureContext } from '../gestures';

/**
 * 裁剪模式里的手势（见 ImageCropper）：
 * - 拖图片：图片在框里平移，框不动，拖到图片边缘就停；
 * - 拖框的手柄：图片不动，框的边跟着走（就是"裁掉"一边），不能拖出图片；
 * - 滚轮：以鼠标所在的点为中心放大缩小。
 * 和其他手势一样每次都从按下时的状态重新算；一次拖动只算一步撤销。
 */

const LABEL = '裁剪图片';

/** 拖动图片 */
export function cropPanGesture(ctx: GestureContext, image: ImageObject, nat: Size, start: ScreenPoint): Gesture {
  const box = objectBox(image);
  const from = ctx.view.stagePoint(start);
  return {
    update(p) {
      const to = ctx.view.stagePoint(p);
      if (!from || !to) return;
      // toLocal 对点是线性的（减中心再旋转），两点在框坐标里的差就是拖动的距离
      const a = toLocal(box, from), b = toLocal(box, to);
      const crop = panCrop(box, nat, image.crop, [b[0] - a[0], b[1] - a[1]]);
      ctx.store.dispatch(updateObject(ctx.slide.id, image.id, { crop }, LABEL, 'crop'));
    },
    end: () => ctx.store.sealHistory(),
  };
}

/** 拖裁剪框的手柄 */
export function cropHandleGesture(ctx: GestureContext, image: ImageObject, nat: Size, handle: Handle): Gesture {
  const box = objectBox(image);
  return {
    update(p) {
      const pointer = ctx.view.stagePoint(p);
      if (!pointer) return;
      ctx.store.dispatch(updateObject(ctx.slide.id, image.id, cropResize(box, nat, image.crop, handle, pointer), LABEL, 'crop'));
    },
    end: () => ctx.store.sealHistory(),
  };
}

/** 滚轮每格（deltaY 100）放大多少倍 */
const WHEEL_STEP = 1.15;

/** 滚轮缩放：以鼠标下的点为中心。连续滚动用同一个 mergeKey，调用方在停下后 sealHistory */
export function cropWheelZoom(ctx: GestureContext, image: ImageObject, nat: Size, at: ScreenPoint, deltaY: number) {
  const box = objectBox(image);
  const pointer = ctx.view.stagePoint(at);
  const anchor: Vec2 = pointer ? toLocal(box, pointer) : [0, 0];
  const zoom = (image.crop?.zoom ?? 1) * WHEEL_STEP ** (-deltaY / 100);
  const crop = zoomCrop(box, nat, image.crop, zoom, anchor);
  ctx.store.dispatch(updateObject(ctx.slide.id, image.id, { crop }, LABEL, 'crop-zoom'));
}
