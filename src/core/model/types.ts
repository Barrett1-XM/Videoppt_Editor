/**
 * 文档模型。整个产品的"唯一事实来源"：界面、渲染、导出、存储都只读写这些结构。
 * 这里不能依赖 React / Three.js / 浏览器 API，保证模型可以在任何环境（测试、服务端、未来的桌面端）使用。
 */

/** 文档结构的版本号。改动结构时 +1，并在 migrate.ts 里补一步迁移。 */
export const SCHEMA_VERSION = 2;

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
}

export interface Theme {
  /** 强调色（#rrggbb），所有效果共用 */
  accent: string;
}

/** 一份演示文稿 */
export interface Presentation {
  schemaVersion: number;
  id: string;
  title: string;
  theme: Theme;
  slides: Slide[];
}
