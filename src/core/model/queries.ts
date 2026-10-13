import type { Presentation, Slide } from './types';

/** 只读查询：从文档里算出派生信息。纯函数。 */

export const totalDuration = (p: Presentation) => p.slides.reduce((n, s) => n + s.duration, 0);

export const indexOfSlide = (p: Presentation, id: string | null | undefined) =>
  id ? p.slides.findIndex((s) => s.id === id) : -1;

export const findSlide = (p: Presentation, id: string | null | undefined): Slide | undefined =>
  id ? p.slides.find((s) => s.id === id) : undefined;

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
