import type { ListKind, RichText, RunFormat, TextParagraph, TextRun } from '../model/types';
import { normalizeColor } from '../objects/colors';

/**
 * 富文本的数据规则：纯文字和富文本互转、规范化、整段改格式。
 *
 * 规范化以后的富文本满足：至少一段；每段里没有空的文字截（空段落最多留一截空文字记格式）；
 * 相邻两截格式相同就合并；格式字段只存有效值。所以"两份富文本长得一样"可以直接比较 JSON。
 */

/** 多级列表最多几级（0～4） */
export const LIST_LEVELS = 5;
/** 一个文本框最多多少字（再多既排不下，也不是演示该有的） */
export const MAX_TEXT_LENGTH = 5000;
/** 字高范围（和 TextStyle.size 一致） */
export const RUN_SIZE_MIN = 0.06;
export const RUN_SIZE_MAX = 4;

export const FORMAT_KEYS = ['bold', 'italic', 'underline', 'strike', 'color', 'size', 'font'] as const;
export type FormatKey = (typeof FORMAT_KEYS)[number];
export const FLAG_KEYS = ['bold', 'italic', 'underline', 'strike'] as const;
export type FlagKey = (typeof FLAG_KEYS)[number];

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const round3 = (v: number) => Math.round(v * 1000) / 1000;

/** 一截文字的格式（去掉文字本身） */
export function formatOf(run: TextRun): RunFormat {
  const { text: _text, ...format } = run;
  return format;
}

export function sameFormat(a: RunFormat, b: RunFormat): boolean {
  return FORMAT_KEYS.every((k) => a[k] === b[k]);
}

/** 纯文字 → 富文本：每行一段，每段一截格式为 format 的文字（缺省没有格式） */
export function richFromPlain(text: string, format: RunFormat = {}): RichText {
  return text.split(/\r?\n/).map((line) => ({ runs: line ? [{ ...format, text: line }] : [] }));
}

/** 一段的纯文字 */
export const paragraphText = (p: TextParagraph) => p.runs.map((r) => r.text).join('');

/** 富文本 → 纯文字（段落之间用换行） */
export function plainText(rt: RichText): string {
  return rt.map(paragraphText).join('\n');
}

/** 没有任何看得见的字（全是空白） */
export const isBlank = (rt: RichText | undefined) => !rt || !plainText(rt).trim();

/** 富文本的长度：每段的字数，段落之间算一个字（就是换行），和光标位置的算法一致 */
export function textLength(rt: RichText): number {
  return rt.reduce((n, p, i) => n + paragraphText(p).length + (i ? 1 : 0), 0);
}

/** 规范化一截文字的格式：非法值丢掉，数值夹紧 */
export function normalizeFormat(raw: Record<string, unknown>, isFont: (v: unknown) => boolean): RunFormat {
  const out: RunFormat = {};
  for (const k of FLAG_KEYS) if (typeof raw[k] === 'boolean') out[k] = raw[k] as boolean;
  const color = normalizeColor(raw.color);
  if (color) out.color = color;
  if (finite(raw.size)) out.size = round3(Math.min(RUN_SIZE_MAX, Math.max(RUN_SIZE_MIN, raw.size)));
  if (isFont(raw.font)) out.font = raw.font as string;
  return out;
}

const isList = (v: unknown): v is ListKind => v === 'bullet' || v === 'number';

/**
 * 规范化富文本。raw 可以是旧版本的纯文字（字符串）。isFont 判断字体 id 是否有效（由调用方给，避免依赖字体目录）。
 * 返回值至少有一段。
 */
export function normalizeRich(raw: unknown, isFont: (v: unknown) => boolean): RichText {
  if (typeof raw === 'string') return normalizeRich(richFromPlain(raw), isFont);
  const list = Array.isArray(raw) ? raw : [];
  const out: RichText = [];
  let total = 0;
  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    const runs: TextRun[] = [];
    for (const rr of Array.isArray(r.runs) ? r.runs : []) {
      if (!rr || typeof rr !== 'object' || typeof (rr as TextRun).text !== 'string') continue;
      // 换行不能出现在一截文字里（换行就是分段），替换成空格
      let text = (rr as TextRun).text.replace(/[\r\n\u2028\u2029]/g, ' ').replace(/\u200b/g, '');
      if (total + text.length > MAX_TEXT_LENGTH) text = text.slice(0, Math.max(0, MAX_TEXT_LENGTH - total));
      total += text.length;
      runs.push({ text, ...normalizeFormat(rr as Record<string, unknown>, isFont) });
    }
    const p: TextParagraph = { runs: compactRuns(runs) };
    if (isList(r.list)) p.list = r.list;
    if (finite(r.level)) { const l = Math.round(Math.min(LIST_LEVELS - 1, Math.max(0, r.level))); if (l) p.level = l; }
    if (r.align === 'left' || r.align === 'center' || r.align === 'right') p.align = r.align;
    out.push(p);
  }
  return out.length ? out : [{ runs: [] }];
}

/**
 * 整理一段里的文字截：去掉空的、合并格式相同的相邻两截。整段都是空的时候，留一截空文字记住格式
 * （没有格式就什么都不留）。
 */
export function compactRuns(runs: readonly TextRun[]): TextRun[] {
  const out: TextRun[] = [];
  for (const r of runs) {
    if (!r.text) continue;
    const last = out[out.length - 1];
    if (last && sameFormat(last, r)) out[out.length - 1] = { ...last, text: last.text + r.text };
    else out.push({ ...r });
  }
  if (out.length) return out;
  const memo = [...runs].reverse().find((r) => Object.keys(formatOf(r)).length);
  return memo ? [{ ...formatOf(memo), text: '' }] : [];
}

/** 把格式修改应用到一截格式上：值为 undefined 的字段去掉（恢复跟随元素） */
export function patchFormat(f: RunFormat, patch: Partial<RunFormat>): RunFormat {
  const out: Record<string, unknown> = { ...f };
  for (const [k, v] of Object.entries(patch)) {
    if (v === undefined) delete out[k];
    else out[k] = v;
  }
  return out as RunFormat;
}

/** 给整份富文本的每一截文字改格式（选中整个元素改格式时用） */
export function formatAll(rt: RichText, patch: Partial<RunFormat>): RichText {
  return rt.map((p) => ({ ...p, runs: compactRuns(p.runs.map((r) => ({ ...patchFormat(formatOf(r), patch), text: r.text }))) }));
}

/** 改每一截文字的格式（fn 返回新格式），例如字号按比例放大 */
export function mapFormats(rt: RichText, fn: (f: RunFormat) => RunFormat): RichText {
  return rt.map((p) => ({ ...p, runs: compactRuns(p.runs.map((r) => ({ ...fn(formatOf(r)), text: r.text }))) }));
}

/** 改每一段（项目符号、缩进、对齐）；fn 返回的字段为 undefined 时去掉 */
export function mapParagraphs(rt: RichText, fn: (p: TextParagraph, index: number) => Partial<Omit<TextParagraph, 'runs'>>): RichText {
  return rt.map((p, i) => cleanParagraph({ ...p, ...fn(p, i) }));
}

/** 去掉段落里值为 undefined 或缺省的字段 */
export function cleanParagraph(p: TextParagraph): TextParagraph {
  const out: TextParagraph = { runs: p.runs };
  if (p.list) out.list = p.list;
  if (p.level) out.level = Math.min(LIST_LEVELS - 1, Math.max(0, Math.round(p.level)));
  if (p.align) out.align = p.align;
  return out;
}

/** 所有用到的格式值（找出用到哪些字体、哪些颜色） */
export function allFormats(rt: RichText): RunFormat[] {
  return rt.flatMap((p) => p.runs.map(formatOf));
}
