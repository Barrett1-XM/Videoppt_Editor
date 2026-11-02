import type { DeckFooter, LogoCorner, Presentation } from '../model/types';

/**
 * 页码、页脚、Logo（Presentation.footer）：整份演示统一设置，每页贴在画面四角。
 * 页脚文字在左下，页码在右下，Logo 在右上（可以换到左上）。
 * 封面缺省不显示，某一页也可以单独关掉（Slide.hideFooter）。
 *
 * 这里只决定"每一页显示什么"，怎么画在 engine/chrome.ts。
 */

/** 页脚文字最多这么多字（一行放得下） */
export const FOOTER_TEXT_MAX = 60;

export const LOGO_CORNERS: readonly { id: LogoCorner; label: string }[] = [
  { id: 'top-right', label: '右上角' },
  { id: 'top-left', label: '左上角' },
];

/** 某一页实际显示的内容。字段没有 = 这个角不画 */
export interface SlideChrome {
  /** 页脚文字 */
  text?: string;
  /** 页码，已经排好版（"3" 或 "3 / 12"） */
  number?: string;
  logo?: string;
  logoAt: LogoCorner;
}

/** 按页面 id 查这一页显示什么；undefined = 什么都不显示 */
export type ChromeLookup = (slideId: string) => SlideChrome | undefined;

/** 不显示页码、页脚的场合（例如效果预览） */
export const noChrome: ChromeLookup = () => undefined;

/** 规范化：页脚文字去掉换行、首尾空白，太长的截掉；什么都不显示时整个去掉 */
export function normalizeFooter(raw: unknown): DeckFooter | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const out: DeckFooter = {};
  if (r.number === true) {
    out.number = true;
    if (r.total === true) out.total = true;
  }
  const text = typeof r.text === 'string' ? Array.from(r.text.replace(/\s+/g, ' ').trim()).slice(0, FOOTER_TEXT_MAX).join('') : '';
  if (text) out.text = text;
  if (typeof r.logo === 'string' && r.logo) {
    out.logo = r.logo;
    if (r.logoAt === 'top-left') out.logoAt = 'top-left';
  }
  if (!out.number && !out.text && !out.logo) return undefined;
  if (r.onCover === true) out.onCover = true;
  return out;
}

/** 第 index 页（从 0 起）显示什么 */
export function slideChrome(doc: Presentation, index: number): SlideChrome | undefined {
  const f = doc.footer;
  const slide = doc.slides[index];
  if (!f || !slide || slide.hideFooter || (index === 0 && !f.onCover)) return undefined;
  const chrome: SlideChrome = { logoAt: f.logoAt ?? 'top-right' };
  if (f.text) chrome.text = f.text;
  if (f.number) chrome.number = f.total ? `${index + 1} / ${doc.slides.length}` : String(index + 1);
  if (f.logo) chrome.logo = f.logo;
  return chrome;
}

/** 整份演示每一页显示什么（放映、导出、缩略图共用） */
export function deckChrome(doc: Presentation): ChromeLookup {
  if (!doc.footer) return noChrome;
  const byId = new Map(doc.slides.map((s, i) => [s.id, slideChrome(doc, i)]));
  return (id) => byId.get(id);
}
