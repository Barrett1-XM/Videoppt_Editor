import type { Command } from './types';
import type { ElementLayout, EnterMotion } from '../model/types';
import { mapSlide, withSlideMap } from './helpers';
import { patchLayout, sameLayout, setLayoutIn } from '../layout/layout';
import { normalizeMotion } from '../motion/motion';

/** 元素相关的编辑命令：布局（拖动、缩放、隐藏、恢复默认）和入场动画 */

/**
 * 修改一个元素的布局（只改 patch 里给出的字段）。
 * 拖动过程中会连续发出很多次，mergeKey 让一次拖动只算一步撤销；松手时调用 sealHistory 结束合并。
 */
export function setElementLayout(slideId: string, key: string, patch: ElementLayout, label = '调整元素'): Command {
  return {
    label,
    mergeKey: `layout:${slideId}:${key}`,
    run: (doc) =>
      mapSlide(doc, slideId, (s) => {
        const current = s.elements?.[key];
        const next = patchLayout(current, patch);
        if (sameLayout(current, next)) return s;
        return withSlideMap(s, 'elements', setLayoutIn(s.elements, key, next));
      }),
  };
}

export function setElementHidden(slideId: string, key: string, hidden: boolean): Command {
  return { ...setElementLayout(slideId, key, { hidden }, hidden ? '隐藏元素' : '显示元素'), mergeKey: undefined };
}

/** 一个元素恢复默认布局 */
export function resetElementLayout(slideId: string, key: string): Command {
  return {
    label: '恢复元素默认布局',
    run: (doc) => mapSlide(doc, slideId, (s) => (s.elements?.[key] ? withSlideMap(s, 'elements', setLayoutIn(s.elements, key, undefined)) : s)),
  };
}

/** 整页所有元素恢复默认布局 */
export function resetSlideLayout(slideId: string): Command {
  return {
    label: '恢复本页默认布局',
    run: (doc) => mapSlide(doc, slideId, (s) => withSlideMap(s, 'elements', undefined)),
  };
}

/**
 * 修改一个元素的入场动画。patch 里没给的字段沿用当前值；
 * 传 null 表示恢复成效果自带的入场动画。
 */
export function setElementMotion(slideId: string, key: string, patch: Partial<EnterMotion> | null, label = '修改入场动画'): Command {
  return {
    label,
    mergeKey: `motion:${slideId}:${key}`,
    run: (doc) =>
      mapSlide(doc, slideId, (s) => {
        const current = s.motions?.[key];
        const next = patch === null ? undefined : normalizeMotion({ ...current, ...patch });
        if (JSON.stringify(current) === JSON.stringify(next)) return s;
        const motions = { ...s.motions };
        if (next) motions[key] = next;
        else delete motions[key];
        return withSlideMap(s, 'motions', Object.keys(motions).length ? motions : undefined);
      }),
  };
}
