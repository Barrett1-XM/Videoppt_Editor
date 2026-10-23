/** 时间相关的纯函数：淡入淡出、导出帧计划。 */

/** 每页开头淡入、结尾淡出的时长（秒） */
export const FADE = 0.5;

const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);

/** 一页在时间 t 的亮度系数。outro=false 时（放映中等待翻页）不淡出 */
export function fadeAt(t: number, duration: number, outro = true) {
  const fin = clamp01(t / FADE);
  const fout = outro ? clamp01((duration - t) / FADE) : 1;
  return Math.min(fin, fout);
}

/** 某页在给定帧率下的帧数 */
export const frameCount = (duration: number, fps: number) => Math.round(duration * fps);

/**
 * 一页的"定格时刻"：入场动画已经播完、还没开始淡出。
 * 缩略图取这一帧，编辑器调整元素时也停在这一帧——这就是观众停留时看到的画面。
 */
export const holdTime = (duration: number) => Math.max(0, duration - 0.8);
