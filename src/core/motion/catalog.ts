/**
 * 入场动画和动画曲线的目录（纯数据）。界面列出选项、文件校验都用这里；
 * 具体怎么动在 engine/motion/presets.ts 实现，两边用 id 对应（有单元测试保证一一对应）。
 */

export interface EnterPresetInfo {
  id: string;
  label: string;
  /** 逐字（逐个部件）入场；元素里没有文字时退化成整体入场 */
  perUnit?: boolean;
  /** 推荐搭配的曲线，用户第一次选这个预设时用它 */
  easing: string;
}

export const ENTER_PRESETS: readonly EnterPresetInfo[] = [
  { id: 'fade', label: '淡入', easing: 'soft' },
  { id: 'rise', label: '上浮', easing: 'soft' },
  { id: 'drop', label: '下落', easing: 'soft' },
  { id: 'slide-left', label: '从左滑入', easing: 'crisp' },
  { id: 'slide-right', label: '从右滑入', easing: 'crisp' },
  { id: 'zoom-in', label: '放大浮现', easing: 'smooth' },
  { id: 'zoom-out', label: '缩小落定', easing: 'heavy' },
  { id: 'push', label: '纵深飞入', easing: 'soft' },
  { id: 'flip', label: '翻转', easing: 'bouncy' },
  { id: 'swing', label: '侧转', easing: 'smooth' },
  { id: 'pop', label: '弹出', easing: 'bouncy' },
  { id: 'spin', label: '旋入', easing: 'smooth' },
  { id: 'chars-rise', label: '逐字升起', perUnit: true, easing: 'soft' },
  { id: 'typewriter', label: '打字机', perUnit: true, easing: 'crisp' },
  { id: 'chars-scatter', label: '逐字聚合', perUnit: true, easing: 'smooth' },
];

export interface EasingInfo {
  id: string;
  label: string;
}

/** 曲线按"感觉"命名，普通用户不需要懂缓动函数 */
export const EASINGS: readonly EasingInfo[] = [
  { id: 'soft', label: '柔和' },
  { id: 'smooth', label: '丝滑' },
  { id: 'crisp', label: '干脆' },
  { id: 'heavy', label: '厚重' },
  { id: 'bouncy', label: '有弹性' },
  { id: 'elastic', label: '灵动' },
];

export const findEnterPreset = (id: string | undefined) => ENTER_PRESETS.find((p) => p.id === id);
export const isEasing = (id: unknown): id is string => EASINGS.some((e) => e.id === id);
