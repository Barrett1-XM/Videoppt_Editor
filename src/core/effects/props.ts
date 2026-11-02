import type { PropItem, PropValue, SlideProps } from '../model/types';
import type { EffectMeta, ListFieldDef, ValueFieldDef } from './types';
import { isAssetRef } from '../music/catalog';

/**
 * 页面内容（props）的规范化：外部来的内容（文件、模板、大纲、以后的 AI）都经过这里，
 * 保证每个字段的类型对、下拉选项合法、列表条数在范围内。
 */

const isScalar = (v: unknown): v is string | number => typeof v === 'string' || (typeof v === 'number' && Number.isFinite(v));

function normalizeValue(f: ValueFieldDef, v: unknown, fallback: PropValue | undefined): string | number | undefined {
  if (!isScalar(v)) return isScalar(fallback) ? fallback : undefined;
  if (f.kind === 'number') {
    const n = Number(v);
    if (!Number.isFinite(n)) return isScalar(fallback) ? fallback : 0;
    return Math.min(f.max ?? Infinity, Math.max(f.min ?? -Infinity, n));
  }
  if (f.kind === 'select') return f.options.some((o) => o.value === v) ? v : (isScalar(fallback) ? fallback : f.options[0]?.value);
  if (f.kind === 'model') return typeof v === 'string' && isAssetRef(v) ? v : '';
  return String(v);
}

/** 列表里新加一条时的空白内容：文字为空，数字为 0，下拉取第一个选项 */
export function blankItem(f: ListFieldDef): PropItem {
  const item: PropItem = {};
  for (const sub of f.fields) item[sub.key] = sub.kind === 'number' ? 0 : sub.kind === 'select' ? sub.options[0]?.value ?? '' : '';
  return item;
}

export function normalizeList(f: ListFieldDef, v: unknown, fallback: PropValue | undefined): PropItem[] {
  const raw = Array.isArray(v) ? v : Array.isArray(fallback) ? fallback : [];
  const items = raw.slice(0, f.max).map((r) => {
    const src = r && typeof r === 'object' ? (r as Record<string, unknown>) : {};
    const item: PropItem = {};
    for (const sub of f.fields) item[sub.key] = normalizeValue(sub, src[sub.key], blankItem(f)[sub.key]) ?? '';
    return item;
  });
  while (items.length < f.min) items.push(blankItem(f));
  return items;
}

/** 规范化整页内容：元数据里声明的字段按类型修正，缺的用默认值补；没声明的字段原样丢掉 */
export function normalizeProps(meta: EffectMeta, raw: Record<string, unknown> | undefined): SlideProps {
  const src = raw ?? {};
  const props: SlideProps = {};
  for (const f of meta.fields) {
    const def = meta.defaults[f.key];
    if (f.kind === 'list') props[f.key] = normalizeList(f, src[f.key], def);
    else {
      const v = normalizeValue(f, src[f.key], def);
      if (v !== undefined) props[f.key] = v;
    }
  }
  return props;
}
