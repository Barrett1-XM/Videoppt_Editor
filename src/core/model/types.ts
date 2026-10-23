/**
 * 文档模型。整个产品的"唯一事实来源"：界面、渲染、导出、存储都只读写这些结构。
 * 这里不能依赖 React / Three.js / 浏览器 API，保证模型可以在任何环境（测试、服务端、未来的桌面端）使用。
 */

/** 文档结构的版本号。改动结构时 +1，并在 migrate.ts 里补一步迁移。 */
export const SCHEMA_VERSION = 3;

export type PropValue = string | number;
export type SlideProps = Record<string, PropValue>;

/** 一页。每页使用一个效果（effect），props 的字段由效果的元数据定义。 */
export interface Slide {
  id: string;
  /** 效果类型，对应 EffectMeta.type */
  effect: string;
  /** 导出/自动播放时这一页的时长（秒） */
  duration: number;
  props: SlideProps;
  /**
   * 用户对页面里各个元素（标题、图片……）做的布局调整，键是元素名（见 EffectMeta.elements）。
   * 只存改过的元素；没有这个字段 = 全部使用效果的默认布局。
   */
  elements?: Record<string, ElementLayout>;
  /**
   * 用户给元素换的入场动画，键是元素名。没有的元素使用效果自带的入场动画。
   */
  motions?: Record<string, EnterMotion>;
}

/** 一个元素的入场动画。preset 见 core/motion/catalog.ts，其余字段缺省时用默认值 */
export interface EnterMotion {
  /** 入场动画预设 */
  preset: string;
  /** 动画曲线 */
  easing?: string;
  /** 从这一页开始到动画开始的时间（秒） */
  delay?: number;
  /** 动画时长（秒） */
  duration?: number;
}

/**
 * 一个元素的布局调整，全部相对于效果给出的默认布局。所有字段可选，缺省即"不调整"。
 * 存相对量而不是绝对坐标，是因为默认位置可能随内容变化（例如产品图的宽高比决定标题放多高）。
 */
export interface ElementLayout {
  /** 水平偏移（舞台单位，向右为正；整个画面宽约 11.2） */
  dx?: number;
  /** 垂直偏移（舞台单位，向上为正；整个画面高约 6.3） */
  dy?: number;
  /** 缩放倍数，以元素中心为原点 */
  scale?: number;
  /** 隐藏这个元素 */
  hidden?: boolean;
}

export interface Theme {
  /** 强调色（#rrggbb），所有效果共用 */
  accent: string;
  /** 整体节奏：所有动画的播放速度倍数，1 = 原速，越大越快。缺省为 1 */
  pace?: number;
}

/** 一份演示文稿 */
export interface Presentation {
  schemaVersion: number;
  id: string;
  title: string;
  theme: Theme;
  slides: Slide[];
}
