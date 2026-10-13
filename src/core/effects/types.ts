import type { PropValue, SlideProps } from '../model/types';

/**
 * 效果的"元数据"：名字、可编辑字段、默认值。
 * 与渲染实现分开存放（渲染在 engine / effects 里），这样文档层、编辑器、大纲导入
 * 都可以知道"有哪些效果、各有哪些字段"，而不需要加载 Three.js。
 */

export type FieldDef =
  | { key: string; label: string; kind: 'text' | 'textarea' | 'color' | 'image' }
  | { key: string; label: string; kind: 'number'; min?: number; max?: number; step?: number };

export type EffectCategory = 'opening' | 'content' | 'data' | 'closing';

export interface EffectMeta {
  type: string;
  name: string;
  description: string;
  category: EffectCategory;
  defaultDuration: number;
  fields: FieldDef[];
  defaults: Record<string, PropValue>;
}

/** 合并默认值：缺失的字段用默认值补上 */
export function withDefaults(meta: EffectMeta, props: SlideProps): SlideProps {
  return { ...meta.defaults, ...props };
}
