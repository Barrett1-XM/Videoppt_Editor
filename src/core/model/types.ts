/**
 * 文档模型。整个产品的"唯一事实来源"：界面、渲染、导出、存储都只读写这些结构。
 * 这里不能依赖 React / Three.js / 浏览器 API，保证模型可以在任何环境（测试、服务端、未来的桌面端）使用。
 */

/** 文档结构的版本号。改动结构时 +1，并在 migrate.ts 里补一步迁移。 */
export const SCHEMA_VERSION = 5;

/** 列表里的一条（一条要点、一位成员、一个节点……），字段由效果元数据的 list 字段定义 */
export type PropItem = Record<string, string | number>;
export type PropValue = string | number | PropItem[];
export type SlideProps = Record<string, PropValue>;

/** 一页。每页使用一个效果（effect），props 的字段由效果的元数据定义。 */
export interface Slide {
  id: string;
  /** 效果类型，对应 EffectMeta.type */
  effect: string;
  /** 导出/自动播放时这一页的时长（秒） */
  duration: number;
  props: SlideProps;
  /** 版式：同一种页面里东西怎么摆（见效果元数据的 variants）。没有 = 效果的第一个版式 */
  variant?: string;
  /** 这一页单独用的画面风格。没有 = 跟随整份演示的风格 */
  look?: string;
  /**
   * 用户对页面里各个元素（标题、图片……）做的布局调整，键是元素名（见 EffectMeta.elements）。
   * 只存改过的元素；没有这个字段 = 全部使用效果的默认布局。
   */
  elements?: Record<string, ElementLayout>;
  /**
   * 用户给元素换的入场动画，键是元素名。没有的元素使用效果自带的入场动画。
   */
  motions?: Record<string, EnterMotion>;
  /** 用户给这一页换的镜头运动。没有 = 用效果自带的镜头（或模板给的默认） */
  camera?: CameraSpec;
  /** 进入这一页时的转场。没有 = 黑场过渡（或模板给的默认） */
  transition?: TransitionSpec;
}

/** 三维向量 [x, y, z]（舞台单位） */
export type Vec3 = [number, number, number];

/** 三次贝塞尔曲线的两个控制点 [x1, y1, x2, y2]，和 CSS cubic-bezier 相同 */
export type BezierCurve = [number, number, number, number];

/** 镜头关键帧（高级模式） */
export interface CameraKey {
  /** 页内时间（秒） */
  t: number;
  pos: Vec3;
  target: Vec3;
  /** 竖直视角（度） */
  fov: number;
}

/** 一页的镜头运动。有关键帧时按关键帧走，否则按预设走 */
export interface CameraSpec {
  /** 镜头预设，见 core/camera/catalog.ts */
  preset: string;
  /** 幅度倍数，1 = 预设原始幅度 */
  intensity?: number;
  /** 运镜时长（秒），之后镜头停稳 */
  duration?: number;
  /** 高级模式：自定义关键帧，至少两个，按时间排序 */
  keys?: CameraKey[];
}

/** 进入一页的转场 */
export interface TransitionSpec {
  /** 转场预设，见 core/transitions/catalog.ts */
  preset: string;
  /** 转场时长（秒） */
  duration?: number;
}

/** 背景音乐 */
export interface MusicSpec {
  /**
   * 音源：内置配乐 "builtin:<id>"，或用户上传的音频 "asset:<id>"（存在本机素材库里，
   * 保存工程文件时会一起打包）
   */
  src: string;
  /** 音量 0～1 */
  volume?: number;
}

/** 一个元素的入场动画。preset 见 core/motion/catalog.ts，其余字段缺省时用默认值 */
export interface EnterMotion {
  /** 入场动画预设 */
  preset: string;
  /** 动画曲线：预设名，或高级模式里的自定义贝塞尔曲线 */
  easing?: string | BezierCurve;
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
  /** 画面风格（背景、字体、卡片、光效），见 core/looks/catalog.ts。缺省为"暗夜辉光" */
  look?: string;
  /** 标题字体，见 core/fonts/catalog.ts。缺省 = 跟随画面风格 */
  font?: string;
}

/** 一份演示文稿 */
export interface Presentation {
  schemaVersion: number;
  id: string;
  title: string;
  theme: Theme;
  slides: Slide[];
  /** 使用的模板。模板给每种页面提供默认的镜头、入场动画和转场，页面上自己改过的优先 */
  templateId?: string;
  /** 背景音乐 */
  music?: MusicSpec;
}
