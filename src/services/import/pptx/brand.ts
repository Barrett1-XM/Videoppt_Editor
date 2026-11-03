import type { BrandKit, SlideObject } from '../../../core/model/types';
import { normalizeBrand } from '../../../core/brand/brand';
import { DEFAULT_FONT } from '../../../core/fonts/catalog';
import type { MasterScope } from './context';
import { fontIdOf } from './text';

/** 主题里当品牌色用的颜色：六个强调色，再加深色 2（很多公司模板把主色放在这里） */
const BRAND_SLOTS = ['accent1', 'accent2', 'accent3', 'accent4', 'accent5', 'accent6', 'tx2'];

/**
 * 从 PowerPoint 母版的主题读出品牌套件：主题的强调色是品牌色（accent1 是主色），标题字体（major）对到字体目录。
 * 字体对不上（落到系统黑体）时不写字体，免得把演示原来的字体换掉。
 */
export function brandFromMaster(master: MasterScope, name?: string, logo?: string): BrandKit | undefined {
  const colors = BRAND_SLOTS.map((k) => master.theme.get(k)).filter((c): c is string => !!c);
  const face = master.fonts.major.ea || master.fonts.major.latin;
  const font = fontIdOf(face);
  return normalizeBrand({ name, colors, font: font === DEFAULT_FONT ? undefined : font, logo });
}

/**
 * 母版装饰里像 Logo 的那张图：最小的一张图片，而且不超过画面的四分之一（大图多半是背景、装饰图）。
 * 舞台单位下画面面积是 frameArea。
 */
export function logoOf(objects: readonly SlideObject[], frameArea: number): string | undefined {
  const images = objects.filter((o): o is Extract<SlideObject, { kind: 'image' }> => o.kind === 'image')
    .map((o) => ({ src: o.src, area: o.w * o.h }))
    .filter((x) => x.area <= frameArea / 4 && x.src.startsWith('data:image/'))
    .sort((a, b) => a.area - b.area);
  return images[0]?.src;
}
