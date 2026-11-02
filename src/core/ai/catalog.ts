import { EffectCatalog } from '../effects/catalog';
import type { EffectMeta, FieldDef, ValueFieldDef } from '../effects/types';
import { TemplateCatalog, TEMPLATE_CATEGORIES } from '../templates';

/**
 * 告诉模型"有哪些页面可以用"。直接从效果目录生成，新增页面类型后 AI 自动会用，不用改提示词。
 *
 * 不给 AI 用的：空白页（要自己摆元素）、全屏大图和 3D 产品（没有用户的图片、模型时画面是空的或者是示意品）。
 * 只在某个版式里才有的图片字段，说明这个版式离不开图片（如"背景大图"），这些版式也不给 AI。
 */
const AI_EXCLUDED_PAGES = new Set(['blank', 'photo', 'product']);

/** 文字类的字段才让 AI 填；图片、模型、颜色留给用户 */
const isWritable = (f: ValueFieldDef) => f.kind === 'text' || f.kind === 'textarea' || f.kind === 'number' || f.kind === 'select';

export function aiPages(): EffectMeta[] {
  return EffectCatalog.list().filter((m) => !AI_EXCLUDED_PAGES.has(m.type));
}

/** 这个版式需要用户的图片才成立（版式专属的图片字段） */
function variantNeedsImage(meta: EffectMeta, variant: string): boolean {
  return meta.fields.some((f) => f.kind === 'image' && f.variants?.includes(variant));
}

/** AI 可以用的版式 id */
export function aiVariants(meta: EffectMeta): string[] {
  return meta.variants.map((v) => v.id).filter((id) => !variantNeedsImage(meta, id));
}

function describeField(f: FieldDef): string | null {
  if (f.kind === 'list') {
    const sub = f.fields.filter(isWritable).map((x) => `${x.key}（${x.label}）`).join('、');
    return `${f.key}: 列表，${f.min}～${f.max} 条，每条有 ${sub}`;
  }
  if (!isWritable(f)) return null;
  if (f.kind === 'number') return `${f.key}: 数字（${f.label}）`;
  if (f.kind === 'select') return `${f.key}: 只能取 ${f.options.map((o) => `"${o.value}"（${o.label}）`).join(' / ')}`;
  return `${f.key}: ${f.kind === 'textarea' ? '一段文字' : '短文字'}（${f.label}）`;
}

/** 一种页面的说明，给模型看 */
export function describePage(meta: EffectMeta): string {
  const variants = aiVariants(meta).map((id) => `${id}（${meta.variants.find((v) => v.id === id)!.label}）`).join('、');
  const fields = meta.fields
    .filter((f) => !f.variants || f.variants.some((v) => aiVariants(meta).includes(v)))
    .map(describeField).filter(Boolean).map((s) => `    - ${s}`).join('\n');
  const image = meta.fields.some((f) => f.kind === 'image' && !f.variants) ? '（页面上有图片位，用户之后自己放图；整份演示里少用）' : '';
  return `- ${meta.type}：${meta.name}。${meta.description}${image}\n  版式：${variants}\n  字段：\n${fields}`;
}

export function describePages(): string {
  return aiPages().map(describePage).join('\n');
}

/** 模板清单（id、名字、场景、说明），让模型按主题挑一套 */
export function describeTemplates(): string {
  return TEMPLATE_CATEGORIES.map((c) => {
    const items = TemplateCatalog.list().filter((t) => t.category === c.id).map((t) => `  - ${t.id}：${t.name}。${t.description}`);
    return `${c.label}：\n${items.join('\n')}`;
  }).join('\n');
}
