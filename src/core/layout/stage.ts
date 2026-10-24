/**
 * 舞台尺寸：镜头在标准机位（z = 10，竖直视角 35°）时，z = 0 平面上画面的宽高（舞台单位）。
 * 效果、自由元素、界面上的数值换算都以它为准。
 */
export const STAGE = { w: 11.2, h: 6.3 } as const;

/**
 * 界面上给用户看的长度单位：按 1920 × 1080 的成片换算成像素（位置、大小、字号都用它），
 * 文档里存的仍然是舞台单位。
 */
export const EXPORT_WIDTH_PX = 1920;
export const PX_PER_UNIT = EXPORT_WIDTH_PX / STAGE.w;

export const unitsToPx = (u: number) => u * PX_PER_UNIT;
export const pxToUnits = (px: number) => px / PX_PER_UNIT;
