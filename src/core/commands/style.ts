import type { Command } from './types';
import type { CameraSpec, SlideBackground, TransitionSpec } from '../model/types';
import { normalizeCamera } from '../camera/camera';
import { normalizeTransition } from '../transitions/catalog';
import { normalizeBackground } from '../background/background';
import { mapSlide, mapSlides, withSlideMap } from './helpers';

/** 页面的镜头、转场、背景命令。传 undefined 表示恢复默认（效果自带的镜头 / 模板的默认 / 黑场）。 */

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

/** 一次给若干页设同一个转场（页面浏览里批量设置）；undefined = 恢复默认 */
export function setSlidesTransition(ids: readonly string[], transition: TransitionSpec | undefined): Command {
  const next = transition ? normalizeTransition(transition) : undefined;
  return {
    label: '修改转场',
    run: (doc) => mapSlides(doc, ids, (s) => (same(next, s.transition) ? s : withSlideMap(s, 'transition', next))),
  };
}

/**
 * 设置几页的背景（undefined = 恢复风格背景）。拖压暗、模糊滑块、选颜色时传同一个 mergeKey，合并为一步撤销。
 * "应用到全部页面"也用它，一步就能撤销。
 */
export function setSlideBackground(ids: readonly string[], background: SlideBackground | undefined, mergeKey?: string): Command {
  const next = normalizeBackground(background);
  return {
    label: next ? '修改页面背景' : '恢复风格背景',
    mergeKey: mergeKey && `background:${ids.join(',')}:${mergeKey}`,
    run: (doc) => ids.reduce((d, id) => mapSlide(d, id, (s) => (same(next, s.background) ? s : withSlideMap(s, 'background', next))), doc),
  };
}
