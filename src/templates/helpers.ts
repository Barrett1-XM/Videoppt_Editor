import type { SlideProps } from '../core/model/types';
import type { TemplateDef } from '../core/templates';

/** 写模板内容用的简写：一页 = 效果 + 示例文字（+ 可选时长） */
export const page = (effect: string, props: SlideProps = {}, duration?: number): TemplateDef['slides'][number] =>
  duration ? { effect, props, duration } : { effect, props };
