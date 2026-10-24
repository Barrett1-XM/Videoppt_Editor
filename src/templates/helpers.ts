import type { SlideProps } from '../core/model/types';
import type { TemplateSlide } from '../core/templates';

/**
 * 写模板内容用的简写：一页 = 页面类型 + 示例文字，可选版式（variant）、
 * 这一页单独的画面风格（look）和时长。
 */
export const page = (effect: string, props: SlideProps = {}, o: Omit<TemplateSlide, 'effect' | 'props'> = {}): TemplateSlide =>
  ({ effect, props, ...o });
