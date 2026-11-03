import type { BrandKit, DeckFooter, Presentation } from '../model/types';
import { isHexColor } from '../objects/colors';
import { normalizeFontId } from '../looks/catalog';

/**
 * 品牌套件（Presentation.brand）：品牌色、标题字体、Logo。
 *
 * 套件本身只是一份记录：存在演示里，颜色选择里多出一排"品牌色"；
 * "应用"时才改动演示——主色成为主题色，字体成为标题字体，Logo 放进页码页脚的 Logo 位置。
 * 同一份套件可以存进"我的品牌"（本机），新建别的演示时一键套上。
 */

/** 最多几个品牌色 */
export const BRAND_MAX_COLORS = 8;
/** 品牌名最多这么多字 */
export const BRAND_NAME_MAX = 30;

/** 规范化：颜色统一小写、去重、最多 8 个；字体不认识的去掉；一个颜色都没有时整个不要 */
export function normalizeBrand(raw: unknown): BrandKit | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const colors = [...new Set((Array.isArray(r.colors) ? r.colors : []).filter(isHexColor).map((c) => c.toLowerCase()))].slice(0, BRAND_MAX_COLORS);
  if (!colors.length) return undefined;
  const out: BrandKit = { colors };
  const name = typeof r.name === 'string' ? Array.from(r.name.replace(/\s+/g, ' ').trim()).slice(0, BRAND_NAME_MAX).join('') : '';
  if (name) out.name = name;
  const font = normalizeFontId(r.font);
  if (font) out.font = font;
  if (typeof r.logo === 'string' && /^(data:image\/|asset:)/.test(r.logo)) out.logo = r.logo;
  return out;
}

/** 主色（第一个品牌色） */
export const brandPrimary = (b: BrandKit): string => b.colors[0];

/** 应用品牌时改哪些地方 */
export interface BrandApplyOptions {
  /** 主色成为主题色（缺省是） */
  accent?: boolean;
  /** 字体成为标题字体（缺省是） */
  font?: boolean;
  /** Logo 放进页码页脚（缺省是） */
  logo?: boolean;
}

/**
 * 把品牌套件用到演示上：记下套件，并按选项换掉主题色、标题字体、页脚 Logo。
 * 套件没有字体或 Logo 时，演示原来的字体、Logo 保持不变。什么都没变时返回原文档。
 */
export function applyBrand(doc: Presentation, brand: BrandKit, o: BrandApplyOptions = {}): Presentation {
  const kit = normalizeBrand(brand);
  if (!kit) return doc;
  let theme = doc.theme;
  if (o.accent !== false && theme.accent !== brandPrimary(kit)) theme = { ...theme, accent: brandPrimary(kit) };
  if (o.font !== false && kit.font && theme.font !== kit.font) theme = { ...theme, font: kit.font };
  let footer: DeckFooter | undefined = doc.footer;
  if (o.logo !== false && kit.logo && footer?.logo !== kit.logo) footer = { ...footer, logo: kit.logo };
  const same = theme === doc.theme && footer === doc.footer && JSON.stringify(kit) === JSON.stringify(doc.brand);
  if (same) return doc;
  const next: Presentation = { ...doc, theme, brand: kit };
  if (footer) next.footer = footer;
  return next;
}

/** 演示里的品牌色（颜色选择里显示）；没有品牌时是空的 */
export const brandColors = (doc: Pick<Presentation, 'brand'>): readonly string[] => doc.brand?.colors ?? [];
