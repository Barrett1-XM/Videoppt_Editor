import type { Command } from './types';
import type { EnterMotion } from '../model/types';
import { mapSlide, withObjects, withSlideMap } from './helpers';
import { patchLayout, sameLayout, setLayoutIn } from '../layout/layout';
import { normalizeMotion } from '../motion/motion';
import { objectIdOf, objectRef } from '../objects/items';
import { patchObject } from './objects';
import { setElementMotion } from './elements';

/**
 * 同时作用于效果元素和自由元素的命令（引用见 core/objects/items.ts）。
 * 画布上的拖动、方向键微调、对齐分布都只关心"把这些东西放到哪"，不需要区分两类。
 */

/**
 * 把一些东西放到新位置。positions 的键是引用，值是 itemPosition 定义的位置：
 * 自由元素是中心 (x, y)，效果元素是偏移 (dx, dy)。拖动时连续发出，同一个 mergeKey 合并成一步撤销。
 */
export function setItemPositions(slideId: string, positions: Record<string, [number, number]>, label = '移动', mergeKey?: string): Command {
  return {
    label,
    mergeKey: mergeKey && `positions:${slideId}:${mergeKey}`,
    run: (doc) => mapSlide(doc, slideId, (s) => {
      let next = s;
      const objects = (s.objects ?? []).map((o) => {
        const p = positions[objectRef(o.id)];
        if (!p) return o;
        // 单独拖动连接线：接的元素没有一起移动的那一端断开（否则线会被拉回原处）
        const moved = (a?: { id: string }) => !!a && !!positions[objectRef(a.id)];
        const detach = o.kind === 'line' ? { from: moved(o.from) ? o.from : undefined, to: moved(o.to) ? o.to : undefined } : {};
        return patchObject(o, { x: p[0], y: p[1], ...detach });
      });
      next = withObjects(next, objects);
      for (const [ref, [dx, dy]] of Object.entries(positions)) {
        if (objectIdOf(ref)) continue;
        const current = next.elements?.[ref];
        const layout = patchLayout(current, { dx, dy });
        if (!sameLayout(current, layout)) next = withSlideMap(next, 'elements', setLayoutIn(next.elements, ref, layout));
      }
      return next;
    }),
  };
}

/**
 * 修改一个东西的入场动画。patch 里没给的字段沿用当前值；null 表示恢复缺省
 * （效果元素恢复效果自带 / 模板给的入场，自由元素恢复成跟着页面出现）。
 */
export function setItemMotion(slideId: string, ref: string, patch: Partial<EnterMotion> | null, label = '修改入场动画'): Command {
  const id = objectIdOf(ref);
  if (!id) return setElementMotion(slideId, ref, patch, label);
  return {
    label,
    mergeKey: `motion:${slideId}:${ref}`,
    run: (doc) => mapSlide(doc, slideId, (s) => {
      const objects = (s.objects ?? []).map((o) => {
        if (o.id !== id) return o;
        const motion = patch === null ? undefined : normalizeMotion({ ...o.motion, ...patch });
        return patchObject(o, { motion });
      });
      return withObjects(s, objects);
    }),
  };
}
