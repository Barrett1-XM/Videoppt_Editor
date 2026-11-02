import type { ColorValue, RichText, TextParagraph } from '../../../core/model/types';
import type { LookDef } from '../../../core/looks/catalog';
import type { FontDef } from '../../../core/fonts/catalog';
import { isBoldWeight, resolveRunFont, runStyle, type ResolvedTextStyle } from '../../../core/objects/text';
import { LIST_INDENT_EM, MARKER_EM } from '../../../core/richtext/lists';
import { color, emu, esc, fontSize, PT_PER_UNIT } from './xml';

/**
 * 富文本 → PowerPoint 的段落（<a:p>）。格式一截一截原样带过去：加粗、斜体、下划线、删除线、颜色、字号、字体；
 * 段落的对齐、项目符号和编号（1. → a. → i.）、缩进级别、行距（固定磅值，和画面一致）、段后距、字间距。
 */
export interface TextContext {
  look: LookDef;
  /** 颜色值（含风格颜色名）→ CSS 颜色 */
  resolve(c: ColorValue): string;
  /** 整个元素的不透明度（乘到文字颜色上） */
  opacity?: number;
}

/** 字体在 PowerPoint 里的名字。系统字体按种类给常见的中文字体 */
export function typeface(def: FontDef): string {
  if (def.family) return def.family;
  return def.kind === 'serif' ? 'SimSun' : 'Microsoft YaHei';
}

/** 每一级编号的样式，和 core/richtext/lists.ts 的 numberLabel 一致 */
const NUMBER_TYPES = ['arabicPeriod', 'alphaLcPeriod', 'romanLcPeriod'];
const BULLETS = ['•', '◦', '▪', '–', '•'];

const hundredthsPt = (units: number) => Math.round(units * PT_PER_UNIT * 100);

function runProps(base: ResolvedTextStyle, f: Parameters<typeof runStyle>[1], ctx: TextContext, tag = 'a:rPr'): string {
  const s = runStyle(base, f, ctx.look);
  const font = typeface(resolveRunFont(s, ctx.look).def);
  const attrs = [
    'lang="zh-CN"', 'altLang="en-US"',
    `sz="${fontSize(s.size)}"`,
    `b="${isBoldWeight(s.weight) ? 1 : 0}"`,
    `i="${s.italic ? 1 : 0}"`,
    s.underline ? 'u="sng"' : '',
    s.strike ? 'strike="sngStrike"' : '',
    base.spacing ? `spc="${hundredthsPt(base.spacing * s.size)}"` : '',
    'dirty="0"',
  ].filter(Boolean).join(' ');
  const fill = `<a:solidFill>${color(ctx.resolve(s.color), ctx.opacity ?? 1)}</a:solidFill>`;
  const fonts = `<a:latin typeface="${esc(font)}"/><a:ea typeface="${esc(font)}"/><a:cs typeface="${esc(font)}"/>`;
  return `<${tag} ${attrs}>${fill}${fonts}</${tag}>`;
}

function paragraphProps(p: TextParagraph, base: ResolvedTextStyle): string {
  const align = p.align ?? base.align;
  const algn = align === 'center' ? 'ctr' : align === 'right' ? 'r' : 'l';
  // 这一段的字号：取第一截的字号（行距、缩进按它算），和画面上的排法一致
  const size = p.runs[0]?.size ?? base.size;
  const level = Math.max(0, Math.min(4, p.level ?? 0));
  let indent = '';
  let bullet = '<a:buNone/>';
  if (p.list) {
    const marL = emu((level * LIST_INDENT_EM + MARKER_EM) * size);
    indent = ` marL="${marL}" indent="${-emu(MARKER_EM * size)}"`;
    bullet = p.list === 'bullet'
      ? `<a:buFont typeface="Arial"/><a:buChar char="${BULLETS[level % BULLETS.length]}"/>`
      : `<a:buFont typeface="+mj-lt"/><a:buAutoNum type="${NUMBER_TYPES[level % NUMBER_TYPES.length]}"/>`;
  } else if (level) {
    indent = ` marL="${emu(level * LIST_INDENT_EM * size)}" indent="0"`;
  }
  const spacing = `<a:lnSpc><a:spcPts val="${hundredthsPt(base.lineHeight * size)}"/></a:lnSpc>`
    + `<a:spcBef><a:spcPts val="0"/></a:spcBef>`
    + `<a:spcAft><a:spcPts val="${hundredthsPt(base.paraSpacing * size)}"/></a:spcAft>`;
  return `<a:pPr algn="${algn}"${indent}${level ? ` lvl="${level}"` : ''}>${spacing}${bullet}</a:pPr>`;
}

/** 一组段落（<a:p>…）：文本框、形状、表格单元格共用 */
export function paragraphs(rt: RichText, base: ResolvedTextStyle, ctx: TextContext): string {
  const list = rt.length ? rt : [{ runs: [] }];
  return list.map((p) => {
    const runs = p.runs.filter((r) => r.text).map((r) => {
      const { text, ...format } = r;
      return `<a:r>${runProps(base, format, ctx)}<a:t>${esc(text)}</a:t></a:r>`;
    }).join('');
    // 段末的格式：空段落（或者段末回车后）新打的字用它
    const { text: _t, ...last } = p.runs[p.runs.length - 1] ?? { text: '' };
    return `<a:p>${paragraphProps(p, base)}${runs}${runProps(base, last, ctx, 'a:endParaRPr')}</a:p>`;
  }).join('');
}

export interface BodyOptions {
  /** 竖直对齐 */
  anchor: 't' | 'ctr' | 'b';
  /** 内边距（舞台单位）：左、上、右、下 */
  inset?: [number, number, number, number];
  /** 文字框跟着文字变高（PowerPoint 里继续打字时） */
  autoFit?: boolean;
  /** 不换行（页码这类一行字） */
  noWrap?: boolean;
}

/** <p:txBody> 或 <a:txBody>（表格单元格里用 a:） */
export function textBody(rt: RichText, base: ResolvedTextStyle, ctx: TextContext, o: BodyOptions, tag = 'p:txBody'): string {
  const [l, t, r, b] = (o.inset ?? [0, 0, 0, 0]).map(emu);
  const body = `<a:bodyPr wrap="${o.noWrap ? 'none' : 'square'}" lIns="${l}" tIns="${t}" rIns="${r}" bIns="${b}" anchor="${o.anchor}" rtlCol="0">`
    + `${o.autoFit ? '<a:spAutoFit/>' : '<a:noAutofit/>'}</a:bodyPr>`;
  return `<${tag}>${body}<a:lstStyle/>${paragraphs(rt, base, ctx)}</${tag}>`;
}

export const anchorOf = (valign: 'top' | 'middle' | 'bottom'): BodyOptions['anchor'] =>
  valign === 'top' ? 't' : valign === 'bottom' ? 'b' : 'ctr';
