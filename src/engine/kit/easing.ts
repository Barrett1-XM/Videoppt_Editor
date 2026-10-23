/** 时间与缓动：全部是纯函数。效果的 update(t) 只用这些来算进度。 */
export const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
/** t 在 [start, start+dur] 内从 0 走到 1 */
export const seg = (t: number, start: number, dur: number) => clamp01((t - start) / dur);
export const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
export const easeOutCubic = (k: number) => 1 - Math.pow(1 - k, 3);
export const easeInOutCubic = (k: number) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
export const easeOutExpo = (k: number) => (k >= 1 ? 1 : 1 - Math.pow(2, -10 * k));
export const easeOutBack = (k: number) => {
  const c1 = 1.70158, c3 = c1 + 1;
  return 1 + c3 * Math.pow(k - 1, 3) + c1 * Math.pow(k - 1, 2);
};

export const easeInOutQuart = (k: number) => (k < 0.5 ? 8 * k * k * k * k : 1 - Math.pow(-2 * k + 2, 4) / 2);
export const easeOutElastic = (k: number) => {
  if (k <= 0) return 0;
  if (k >= 1) return 1;
  return Math.pow(2, -10 * k) * Math.sin((k * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1;
};
