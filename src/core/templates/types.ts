import type { CameraSpec, EnterMotion, MusicSpec, SlideProps, Theme, TransitionSpec } from '../model/types';

/** 模板给某种页面（某个效果）的默认风格。页面上自己设置过的优先 */
export interface SlideStyle {
  camera?: CameraSpec;
  transition?: TransitionSpec;
  /** 元素名 → 入场动画 */
  motions?: Record<string, EnterMotion>;
}

export type TemplateCategory = 'pitch' | 'launch' | 'review' | 'event' | 'brand' | 'course';

export const TEMPLATE_CATEGORIES: readonly { id: TemplateCategory; label: string }[] = [
  { id: 'pitch', label: '融资路演' },
  { id: 'launch', label: '产品发布会' },
  { id: 'review', label: '年终汇报' },
  { id: 'event', label: '活动年会' },
  { id: 'brand', label: '品牌宣传' },
  { id: 'course', label: '分享培训' },
];

/** 模板里的一页：页面类型 + 示例内容，可以指定版式和这一页单独的画面风格 */
export interface TemplateSlide {
  effect: string;
  props?: SlideProps;
  variant?: string;
  look?: string;
  duration?: number;
}

/** 模板：一份纯数据，不含代码。设计师以后可以在编辑器里做好一套演示，再"另存为模板" */
export interface TemplateDef {
  id: string;
  name: string;
  category: TemplateCategory;
  description: string;
  theme: Theme;
  music?: MusicSpec;
  /** 效果类型 → 默认风格 */
  styles: Record<string, SlideStyle>;
  /** 用这个模板新建时的页面（带示例文字） */
  slides: TemplateSlide[];
}
