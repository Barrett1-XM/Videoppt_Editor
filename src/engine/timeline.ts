/** 时间相关的纯函数。淡入淡出和画面计划在 core/timeline（导出、放映、预览共用），这里转出并补充引擎专用的。 */
export { FADE, fadeAt } from '../core/timeline/plan';

/** 某页在给定帧率下的帧数 */
export const frameCount = (duration: number, fps: number) => Math.round(duration * fps);

/**
 * 一页的"定格时刻"：入场动画已经播完、还没开始淡出。
 * 缩略图取这一帧，编辑器调整元素时也停在这一帧——这就是观众停留时看到的画面。
 */
export const holdTime = (duration: number) => Math.max(0, duration - 0.8);
