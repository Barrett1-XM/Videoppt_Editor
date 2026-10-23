import type { PropValue, SlideProps } from '../model/types';

/**
 * 效果的"元数据"：名字、可编辑字段、默认值。
 * 与渲染实现分开存放（渲染在 engine / effects 里），这样文档层、编辑器、大纲导入
 * 都可以知道"有哪些效果、各有哪些字段"，而不需要加载 Three.js。
 */

export type FieldDef =
  | { key: string; label: string; kind: 'text' | 'textarea' | 'color' | 'image' }
  | { key: string; label: string; kind: 'number'; min?: number; max?: number; step?: number }
  | { key: string; label: string; kind: 'select'; options: readonly { value: string; label: string }[] };

/**
 * 页面里一个可以被用户单独调整（拖动、缩放、隐藏）的元素，例如标题、产品图。
 * 渲染器用同样的 key 调用 ctx.element(key) 创建它。
 */
export interface ElementDef {
  key: string;
  /** 给用户看的名字 */
  label: string;
  /**
   * 效果自带动画里这个元素开始入场的时间（秒）。用户换成别的入场动画时，以它作为默认延迟，
   * 保证换了动画元素还是按原来的先后顺序出场。
   */
  enterAt: number;
}

export type EffectCategory = 'opening' | 'content' | 'data' | 'closing';

export interface EffectMeta {
  type: string;
  name: string;
  description: string;
  category: EffectCategory;
  defaultDuration: number;
  fields: FieldDef[];
  defaults: Record<string, PropValue>;
  /** 可调整的元素，顺序就是编辑器元素列表的顺序 */
  elements: ElementDef[];
}

export const elementKeys = (meta: EffectMeta) => meta.elements.map((e) => e.key);

/** 合并默认值：缺失的字段用默认值补上 */
export function withDefaults(meta: EffectMeta, props: SlideProps): SlideProps {
  return { ...meta.defaults, ...props };
}
