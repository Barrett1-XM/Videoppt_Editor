import type { PropItem, PropValue, SlideProps } from '../model/types';

/**
 * 效果的"元数据"：名字、可编辑字段、版式、默认值。
 * 与渲染实现分开存放（渲染在 engine / effects 里），这样文档层、编辑器、大纲导入
 * 都可以知道"有哪些效果、各有哪些字段"，而不需要加载 Three.js。
 */

interface FieldBase {
  key: string;
  label: string;
  /** 只在这些版式里用到（编辑器只在这些版式下显示）。没有 = 所有版式都用 */
  variants?: readonly string[];
}

/** 单个值的字段（列表里每一条的字段也只能是这些） */
export type ValueFieldDef =
  | (FieldBase & { kind: 'text' | 'textarea' | 'color' | 'image' })
  /** 3D 模型（.glb）：值是素材库引用 "asset:<id>"，文件本身存在本机素材库，不放进文档 */
  | (FieldBase & { kind: 'model' })
  | (FieldBase & { kind: 'number'; min?: number; max?: number; step?: number })
  | (FieldBase & { kind: 'select'; options: readonly { value: string; label: string }[] });

/**
 * 列表字段：数量可变的一组条目（要点、成员、时间节点……）。值是 PropItem[]，
 * 条数夹在 min～max 之间，每条的字段由 fields 定义。
 */
export interface ListFieldDef extends FieldBase {
  kind: 'list';
  /** 一条叫什么（"要点"、"成员"），编辑器里显示成"要点 1"、"添加要点" */
  itemLabel: string;
  min: number;
  max: number;
  fields: readonly ValueFieldDef[];
}

export type FieldDef = ValueFieldDef | ListFieldDef;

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
  /**
   * 列表元素：列表字段里每一条对应一个元素，key 和名字后面加序号（card → card1、card2……），
   * 第 i 条的 enterAt = enterAt + i × stagger。
   */
  list?: { field: string; stagger: number };
  /** 列表元素展开后（见 elementsOf）：对应列表字段 field 的第 index 条（从 0 开始） */
  item?: { field: string; index: number };
  /** 只在这些版式里有这个元素。没有 = 所有版式都有 */
  variants?: readonly string[];
}

/** 版式示意图里的一块：位置和大小是画面的比例（0～1，左上角为原点） */
export interface SketchBox {
  x: number;
  y: number;
  w: number;
  h: number;
  kind: 'title' | 'text' | 'image' | 'accent' | 'card';
}

/** 一个版式：同一种页面里东西怎么摆。纯数据，渲染器按 id 决定构图 */
export interface VariantDef {
  id: string;
  label: string;
  /** 编辑器里的小示意图 */
  sketch: readonly SketchBox[];
}

/** 页面用途：开场和分隔、内容、数据、结尾，以及自由排版（空白页） */
export type EffectCategory = 'opening' | 'content' | 'data' | 'closing' | 'free';

export interface EffectMeta {
  type: string;
  name: string;
  description: string;
  category: EffectCategory;
  defaultDuration: number;
  fields: FieldDef[];
  defaults: Record<string, PropValue>;
  /** 版式，至少一个；第一个是默认版式 */
  variants: readonly VariantDef[];
  /** 可调整的元素，顺序就是编辑器元素列表的顺序 */
  elements: ElementDef[];
}

/** 合并默认值：缺失的字段用默认值补上 */
export function withDefaults(meta: EffectMeta, props: SlideProps): SlideProps {
  return { ...meta.defaults, ...props };
}

/** 页面实际使用的版式 id：没有设置或不认识时用第一个 */
export function resolveVariant(meta: EffectMeta, id: string | undefined): string {
  return meta.variants.some((v) => v.id === id) ? id! : meta.variants[0].id;
}

export const isListField = (f: FieldDef): f is ListFieldDef => f.kind === 'list';

/** 在这个版式下要显示的字段 */
export const fieldsFor = (meta: EffectMeta, variant: string | undefined): FieldDef[] => {
  const v = resolveVariant(meta, variant);
  return meta.fields.filter((f) => !f.variants || f.variants.includes(v));
};

/** 列表字段当前的条目（不是数组时当作空列表） */
export function listItems(props: SlideProps, key: string): PropItem[] {
  const v = props[key];
  return Array.isArray(v) ? v : [];
}

/**
 * 一页实际有哪些元素：按版式筛掉不用的，列表元素按条数展开。
 * 引擎创建元素、编辑器列元素都用它，保证两边一致。
 */
export function elementsOf(meta: EffectMeta, props: SlideProps, variant: string | undefined): ElementDef[] {
  const v = resolveVariant(meta, variant);
  const merged = withDefaults(meta, props);
  const out: ElementDef[] = [];
  for (const e of meta.elements) {
    if (e.variants && !e.variants.includes(v)) continue;
    if (!e.list) { out.push(e); continue; }
    listItems(merged, e.list.field).forEach((_, i) => {
      out.push({ key: `${e.key}${i + 1}`, label: `${e.label} ${i + 1}`, enterAt: e.enterAt + i * e.list!.stagger, item: { field: e.list!.field, index: i } });
    });
  }
  return out;
}

/**
 * 这个效果所有可能出现的元素名（所有版式、列表取最多条数）。
 * 校验文件时用它：用户删掉一条再加回来、换版式再换回来，原来的微调不会丢。
 */
export function allElementKeys(meta: EffectMeta): string[] {
  const keys: string[] = [];
  for (const e of meta.elements) {
    if (!e.list) { if (!keys.includes(e.key)) keys.push(e.key); continue; }
    const field = meta.fields.find((f) => f.key === e.list!.field);
    const max = field && isListField(field) ? field.max : 0;
    for (let i = 1; i <= max; i++) keys.push(`${e.key}${i}`);
  }
  return keys;
}

/** 列表里第 index 条的图片字段在渲染上下文 images 里的键，例如 members.0.photo */
export const imageKey = (list: string, index: number, field: string) => `${list}.${index}.${field}`;
