import { DESIGN_ASPECT } from '../../core/layout/aspect';

/** 标准机位：镜头在 (0, 0, STANDARD_DISTANCE) 看向原点，竖直视角 STANDARD_FOV。舞台平面 z = 0 正好铺满 16:9 的画面 */
export const STANDARD_DISTANCE = 10;
export const STANDARD_FOV = 35;

/**
 * 按画面比例调整镜头的竖直视角，让 16:9 的设计区始终完整地在画面里（规则见 core/layout/aspect.ts）。
 *
 * 效果、镜头预设、关键帧里写的视角都是按 16:9 设计的：
 * - 画面比 16:9 宽：竖直视角不变，左右看到更多；
 * - 画面比 16:9 窄：放大竖直视角，让水平方向看到的范围和 16:9 时一样，上下看到更多。
 * 推拉、变焦这些镜头运动按同样的比例换算，所以在任何比例下动作都一样。
 */
export function fitFov(fov: number, aspect: number): number {
  if (aspect >= DESIGN_ASPECT) return fov;
  const half = (fov * Math.PI) / 360;
  return (Math.atan(Math.tan(half) * (DESIGN_ASPECT / aspect)) * 360) / Math.PI;
}
