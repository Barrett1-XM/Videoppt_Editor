import { STAGE } from '../../../core/layout/stage';
import { stageFrame } from '../../../core/layout/aspect';
import { parseCss } from '../../../core/objects/table';

/**
 * 写 PPTX（Office Open XML）用的小工具：转义、单位换算、颜色。
 *
 * 单位：PowerPoint 用 EMU（1 英寸 = 914400）。幻灯片是 16:9 宽屏 13.333 × 7.5 英寸，
 * 正好对应舞台 11.2 × 6.3，所以舞台上的 1 个单位 = SLIDE_W / 11.2 EMU，字号的 1 个单位 = 540 / 6.3 磅。
 */

export const XML_HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';

export const NS = {
  a: 'http://schemas.openxmlformats.org/drawingml/2006/main',
  r: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
  p: 'http://schemas.openxmlformats.org/presentationml/2006/main',
  c: 'http://schemas.openxmlformats.org/drawingml/2006/chart',
  rels: 'http://schemas.openxmlformats.org/package/2006/relationships',
  types: 'http://schemas.openxmlformats.org/package/2006/content-types',
  /** 兼容标记（新功能写在 mc:Choice 里，旧版本读 mc:Fallback） */
  mc: 'http://schemas.openxmlformats.org/markup-compatibility/2006',
  /** PowerPoint 2019 起的"平滑"转场 */
  p159: 'http://schemas.microsoft.com/office/powerpoint/2015/09/main',
} as const;

/** 关系类型 */
export const REL = {
  officeDocument: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument',
  coreProps: 'http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties',
  extProps: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties',
  slide: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide',
  slideMaster: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster',
  slideLayout: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout',
  notesMaster: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/notesMaster',
  notesSlide: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/notesSlide',
  theme: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme',
  image: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/image',
  chart: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/chart',
  package: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/package',
  presProps: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/presProps',
  viewProps: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/viewProps',
  tableStyles: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/tableStyles',
} as const;

/** XML 允许的字符：制表、换行、回车和其他可见字符（控制字符、U+FFFE、U+FFFF 不允许） */
const xmlChar = (c: number) => c === 0x9 || c === 0xa || c === 0xd || (c >= 0x20 && c < 0xfffe) || c >= 0x10000;

/** XML 文本和属性值转义；去掉 XML 不允许的字符 */
export function esc(s: string): string {
  let clean = s;
  for (const ch of s) {
    if (!xmlChar(ch.codePointAt(0)!)) {
      clean = Array.from(s).filter((x) => xmlChar(x.codePointAt(0)!)).join('');
      break;
    }
  }
  return clean.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// ---------- 单位 ----------

export const SLIDE_W = 12192000;
export const SLIDE_H = 6858000;
/** 舞台 1 个单位是多少 EMU */
export const EMU_PER_UNIT = SLIDE_W / STAGE.w;
/** 舞台 1 个单位的字高是多少磅 */
export const PT_PER_UNIT = 540 / STAGE.h;

export const emu = (units: number) => Math.round(units * EMU_PER_UNIT);

/**
 * PowerPoint 的页面：大小（EMU）和页面左上角在舞台坐标里的位置。
 * 画面比例不是 16:9 时页面相应变宽或变高，16:9 的设计区在正中间（见 core/layout/aspect.ts）。
 */
export interface PptxPage {
  cx: number;
  cy: number;
  left: number;
  top: number;
}

export function pptxPage(ratio: number): PptxPage {
  const f = stageFrame(ratio);
  return { cx: emu(f.w), cy: emu(f.h), left: -f.w / 2, top: f.h / 2 };
}

/** 舞台上的点（中心原点、y 向上）→ 页面上的 EMU（左上角原点、y 向下） */
export const pagePoint = (page: PptxPage, x: number, y: number): [number, number] => [emu(x - page.left), emu(page.top - y)];
/** 字号（DrawingML 用百分之一磅） */
export const fontSize = (units: number) => Math.max(100, Math.round(units * PT_PER_UNIT * 100));
/** 角度（DrawingML 用六万分之一度，顺时针为正，和舞台的 rotation 一致） */
export const angle = (deg: number) => Math.round((((deg % 360) + 360) % 360) * 60000);

/**
 * 元素框（舞台坐标：中心点、y 向上）→ PowerPoint 的位置和大小（左上角、y 向下）。
 * 旋转绕框的中心，两边一致，所以旋转的元素直接带上 rot 就行。
 */
export function frame(o: { x: number; y: number; w: number; h: number }, page: PptxPage) {
  const [x, y] = pagePoint(page, o.x - o.w / 2, o.y + o.h / 2);
  return {
    x,
    y,
    cx: Math.max(1, emu(o.w)),
    cy: Math.max(1, emu(o.h)),
  };
}

/** <a:xfrm>：位置、大小、旋转、翻转 */
export function xfrm(o: { x: number; y: number; w: number; h: number }, page: PptxPage, rotation = 0, flip: { h?: boolean; v?: boolean } = {}, tag = 'a:xfrm') {
  const f = frame(o, page);
  const attrs = [rotation ? ` rot="${angle(rotation)}"` : '', flip.h ? ' flipH="1"' : '', flip.v ? ' flipV="1"' : ''].join('');
  return `<${tag}${attrs}><a:off x="${f.x}" y="${f.y}"/><a:ext cx="${f.cx}" cy="${f.cy}"/></${tag}>`;
}

// ---------- 颜色 ----------

/** CSS 颜色 → 六位十六进制和透明度；认不出的颜色当黑色 */
export function rgb(css: string): { hex: string; alpha: number } {
  const c = parseCss(css.trim());
  if (!c) return { hex: '000000', alpha: 1 };
  const hex = c.slice(0, 3).map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('').toUpperCase();
  return { hex, alpha: Math.max(0, Math.min(1, c[3])) };
}

/** <a:srgbClr>，透明度乘上 opacity；完全不透明时不写 alpha */
export function color(css: string, opacity = 1): string {
  const { hex, alpha } = rgb(css);
  const a = Math.round(alpha * opacity * 100000);
  return a >= 100000 ? `<a:srgbClr val="${hex}"/>` : `<a:srgbClr val="${hex}"><a:alpha val="${Math.max(0, a)}"/></a:srgbClr>`;
}

export const solidFill = (css: string, opacity = 1) => `<a:solidFill>${color(css, opacity)}</a:solidFill>`;
