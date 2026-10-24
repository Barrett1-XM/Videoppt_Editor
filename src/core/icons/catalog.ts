import { ICON_CATEGORIES, ICON_DATA } from './data.generated';

/**
 * 图标库（纯数据）：215 个线条图标，按用途分成 7 类。图标的几何是 24 × 24 画布上的路径字符串，
 * 渲染端用 Path2D 描边画进贴图，界面直接画成 SVG，两边是同一份数据。
 * 增删图标：改 scripts/icons/icons.json，再运行 npm run icons。
 */

export interface IconInfo {
  id: string;
  label: string;
  category: string;
  /** 24 × 24 画布上的路径，按线宽 2、圆头圆角描边 */
  paths: readonly string[];
}

/** 图标画布的边长，和线宽 */
export const ICON_BOX = 24;
export const ICON_STROKE = 2;

export const ICONS: readonly IconInfo[] = ICON_DATA;
export const ICON_GROUPS = ICON_CATEGORIES;

export const findIcon = (id: unknown): IconInfo | undefined => ICONS.find((i) => i.id === id);

/** 按名字或分类名搜索图标（空字符串返回全部） */
export function searchIcons(query: string): IconInfo[] {
  const q = query.trim();
  if (!q) return [...ICONS];
  const groups = new Set(ICON_GROUPS.filter((g) => g.label.includes(q)).map((g) => g.id));
  return ICONS.filter((i) => i.label.includes(q) || i.id.includes(q.toLowerCase()) || groups.has(i.category));
}
