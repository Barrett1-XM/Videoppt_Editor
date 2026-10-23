import type { Command } from './types';
import type { CameraSpec, TransitionSpec } from '../model/types';
import { normalizeCamera } from '../camera/camera';
import { normalizeTransition } from '../transitions/catalog';
import { mapSlide, withSlideMap } from './helpers';

/** 页面的镜头、转场命令。传 undefined 表示恢复默认（效果自带的镜头 / 模板的默认 / 黑场）。 */

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** 设置一页的镜头。拖动幅度、时长滑块时连续修改合并为一步撤销 */
export function setSlideCamera(id: string, camera: CameraSpec | undefined): Command {
  return {
    label: '修改镜头',
    mergeKey: `camera:${id}`,
    run: (doc) =>
      mapSlide(doc, id, (s) => {
        const next = camera ? normalizeCamera(camera) : undefined;
        return same(next, s.camera) ? s : withSlideMap(s, 'camera', next);
      }),
  };
}

/** 设置进入这一页时的转场 */
export function setSlideTransition(id: string, transition: TransitionSpec | undefined): Command {
  return {
    label: '修改转场',
    mergeKey: `transition:${id}`,
    run: (doc) =>
      mapSlide(doc, id, (s) => {
        const next = transition ? normalizeTransition(transition) : undefined;
        return same(next, s.transition) ? s : withSlideMap(s, 'transition', next);
      }),
  };
}
