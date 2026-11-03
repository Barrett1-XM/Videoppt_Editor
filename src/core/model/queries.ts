import type { Presentation, Slide } from './types';
import { isMasterSlideId, masterSlide } from '../master/master';

/** 只读查询：从文档里算出派生信息。纯函数。 */

export const totalDuration = (p: Presentation) => p.slides.reduce((n, s) => n + s.duration, 0);

export const indexOfSlide = (p: Presentation, id: string | null | undefined) =>
  id ? p.slides.findIndex((s) => s.id === id) : -1;

/** 按 id 找页面；母版的 id（MASTER_SLIDE_ID）找到的是母版的虚拟页面（见 core/master） */
export const findSlide = (p: Presentation, id: string | null | undefined): Slide | undefined =>
  !id ? undefined : isMasterSlideId(id) ? masterSlide(p) : p.slides.find((s) => s.id === id);

/**
 * 从第 from 页往 d 方向（1 往后、-1 往前）走，第一张没隐藏的页；没有了返回 -1。
 * 放映时"下一页""上一页"跳过隐藏的页。
 */
export function nextShownIndex(p: Pick<Presentation, 'slides'>, from: number, d: 1 | -1): number {
  for (let i = from + d; i >= 0 && i < p.slides.length; i += d) if (!p.slides[i].hidden) return i;
  return -1;
}

/**
 * 去掉隐藏的页（导出视频、PDF 用）。全部都隐藏时原样返回：一页都不导出没有意义。
 */
export function withoutHidden(p: Presentation): Presentation {
  const slides = p.slides.filter((s) => !s.hidden);
  return slides.length === p.slides.length || !slides.length ? p : { ...p, slides };
}

/** 把整份文稿的全局时间换算成"第几页 + 页内时间"（导出、未来的时间线视图都会用到） */
export function locateTime(p: Presentation, t: number): { index: number; local: number } | null {
  let acc = 0;
  for (let i = 0; i < p.slides.length; i++) {
    const d = p.slides[i].duration;
    if (t < acc + d) return { index: i, local: t - acc };
    acc += d;
  }
  return null;
}
