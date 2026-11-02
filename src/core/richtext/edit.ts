import type { RichText, RunFormat, TextParagraph, TextRun } from '../model/types';
import { cleanParagraph, compactRuns, formatOf, paragraphText, patchFormat, sameFormat, textLength } from './rich';

/**
 * 按位置编辑富文本（画面上直接打字时用）。位置是整份文字里的字符序号：每段的字数相加，段落之间算一个字，
 * 和 JavaScript 字符串的下标一致（一个表情可能占两个）。所有函数都返回新的富文本，不改原来的。
 */

/** 位置落在第几段、段里第几个字 */
export function locate(rt: RichText, offset: number): { p: number; at: number } {
  let rest = Math.max(0, offset);
  for (let i = 0; i < rt.length; i++) {
    const len = paragraphText(rt[i]).length;
    if (rest <= len) return { p: i, at: rest };
    rest -= len + 1;
  }
  const last = rt.length - 1;
  return { p: last, at: paragraphText(rt[last]).length };
}

/** 第 p 段第一个字的位置 */
export function paragraphStart(rt: RichText, p: number): number {
  let n = 0;
  for (let i = 0; i < p; i++) n += paragraphText(rt[i]).length + 1;
  return n;
}

/** 把一段在段内位置 at 处切成两半（文字截也从中间切开） */
function splitRuns(runs: readonly TextRun[], at: number): [TextRun[], TextRun[]] {
  const left: TextRun[] = [], right: TextRun[] = [];
  let pos = 0;
  for (const r of runs) {
    const end = pos + r.text.length;
    if (end <= at) left.push(r);
    else if (pos >= at) right.push(r);
    else {
      left.push({ ...r, text: r.text.slice(0, at - pos) });
      right.push({ ...r, text: r.text.slice(at - pos) });
    }
    pos = end;
  }
  // 空的文字截（空段落记格式用的）留在左边
  if (!runs.some((r) => r.text) && runs.length) return [[...runs], []];
  return [left, right];
}

/** 段内位置 at 前面那个字的格式；在段首时是这段第一截的格式（空段落是它记住的格式） */
function formatInParagraph(p: TextParagraph, at: number): RunFormat {
  let pos = 0;
  for (const r of p.runs) {
    const end = pos + r.text.length;
    if (at > pos && at <= end) return formatOf(r);
    pos = end;
  }
  return p.runs[0] ? formatOf(p.runs[0]) : {};
}

/** 在位置 offset 打字会是什么格式：跟前面那个字一样（和常见文字处理软件一致） */
export function formatAt(rt: RichText, offset: number): RunFormat {
  const { p, at } = locate(rt, offset);
  return formatInParagraph(rt[p], at);
}

/** 删掉 [from, to) 之间的文字；跨段时后面那段的剩余部分接到前面那段，段落设置用前面那段的 */
export function deleteRange(rt: RichText, from: number, to: number): RichText {
  const a = Math.min(from, to), b = Math.max(from, to);
  if (a === b) return rt;
  const s = locate(rt, a), e = locate(rt, b);
  const head = splitRuns(rt[s.p].runs, s.at)[0];
  const tail = splitRuns(rt[e.p].runs, e.at)[1];
  // 整段的文字都删掉时，记住开头的格式（接着打字还是这个格式）
  const memo: TextRun[] = head.length || tail.length ? [] : [{ ...formatInParagraph(rt[s.p], s.at + 1), text: '' }];
  const merged = cleanParagraph({ ...rt[s.p], runs: compactRuns([...head, ...memo, ...tail]) });
  return [...rt.slice(0, s.p), merged, ...rt.slice(e.p + 1)];
}

/**
 * 在 [from, to) 处换成 text（先删后插；text 里的换行会分段，新段落沿用所在段落的项目符号、缩进和对齐）。
 * format 是插入的文字的格式，缺省 = 插入位置前面那个字的格式。
 */
export function replaceRange(rt: RichText, from: number, to: number, text: string, format?: RunFormat): RichText {
  const a = Math.min(from, to);
  const fmt = format ?? formatAt(rt, a);
  const cleared = deleteRange(rt, from, to);
  if (!text) return cleared;
  const { p, at } = locate(cleared, a);
  const para = cleared[p];
  const [left, right] = splitRuns(para.runs, at);
  const lines = text.replace(/\r\n?/g, '\n').replace(/\u200b/g, '').split('\n');
  const settings = { list: para.list, level: para.level, align: para.align };
  const made: TextParagraph[] = lines.map((line, i) => {
    const runs = [...(i === 0 ? left : []), ...(line ? [{ ...fmt, text: line }] : []), ...(i === lines.length - 1 ? right : [])];
    return cleanParagraph({ ...settings, runs: compactRuns(runs.length ? runs : [{ ...fmt, text: '' }]) });
  });
  return [...cleared.slice(0, p), ...made, ...cleared.slice(p + 1)];
}

/** 在 offset 处换段（回车）。新的一段接着用光标处的格式和这一段的项目符号、缩进 */
export function splitParagraph(rt: RichText, offset: number, format?: RunFormat): RichText {
  const { p, at } = locate(rt, offset);
  const para = rt[p];
  const fmt = format ?? formatInParagraph(para, at);
  const [left, right] = splitRuns(para.runs, at);
  const first = cleanParagraph({ ...para, runs: compactRuns(left.length ? left : [{ ...formatInParagraph(para, at), text: '' }]) });
  const second = cleanParagraph({ ...para, runs: compactRuns(right.length ? right : [{ ...fmt, text: '' }]) });
  return [...rt.slice(0, p), first, second, ...rt.slice(p + 1)];
}

/** 给 [from, to) 之间的文字改格式（patch 里值为 undefined 的字段去掉，恢复跟随元素） */
export function formatRange(rt: RichText, from: number, to: number, patch: Partial<RunFormat>): RichText {
  const a = Math.min(from, to), b = Math.max(from, to);
  if (a === b) return rt;
  const s = locate(rt, a), e = locate(rt, b);
  return rt.map((para, i) => {
    if (i < s.p || i > e.p) return para;
    const lo = i === s.p ? s.at : 0;
    const hi = i === e.p ? e.at : paragraphText(para).length;
    if (lo >= hi && paragraphText(para).length) return para;
    if (!paragraphText(para).length) {
      // 选区经过的空段落：改它记住的格式
      const memo = { ...patchFormat(para.runs[0] ? formatOf(para.runs[0]) : {}, patch), text: '' };
      return cleanParagraph({ ...para, runs: compactRuns([memo]) });
    }
    const [head, rest] = splitRuns(para.runs, lo);
    const [mid, tail] = splitRuns(rest, hi - lo);
    const changed = mid.map((r) => ({ ...patchFormat(formatOf(r), patch), text: r.text }));
    return cleanParagraph({ ...para, runs: compactRuns([...head, ...changed, ...tail]) });
  });
}

/** [from, to) 经过哪几段（光标没选字时就是光标所在的那段） */
export function paragraphSpan(rt: RichText, from: number, to: number): [number, number] {
  const a = locate(rt, Math.min(from, to)).p, b = locate(rt, Math.max(from, to)).p;
  return [a, b];
}

/** 改 [from, to) 经过的那几段的段落设置 */
export function formatParagraphs(rt: RichText, from: number, to: number, fn: (p: TextParagraph) => Partial<Omit<TextParagraph, 'runs'>>): RichText {
  const [a, b] = paragraphSpan(rt, from, to);
  return rt.map((p, i) => (i < a || i > b ? p : cleanParagraph({ ...p, ...fn(p) })));
}

/**
 * [from, to) 里的文字共同的格式：某个字段处处一样就是那个值，不一样就是 'mixed'。
 * 光标没选字时是光标处的格式（接着打字会用的格式）。
 */
export type CommonFormat = { [K in keyof RunFormat]?: RunFormat[K] | 'mixed' };

export function commonFormat(rt: RichText, from: number, to: number): CommonFormat {
  const a = Math.min(from, to), b = Math.max(from, to);
  const formats: RunFormat[] = [];
  if (a === b) formats.push(formatAt(rt, a));
  else {
    const s = locate(rt, a), e = locate(rt, b);
    for (let i = s.p; i <= e.p; i++) {
      const para = rt[i];
      const lo = i === s.p ? s.at : 0;
      const hi = i === e.p ? e.at : paragraphText(para).length;
      let pos = 0;
      for (const r of para.runs) {
        const end = pos + r.text.length;
        if (end > lo && pos < hi) formats.push(formatOf(r));
        pos = end;
      }
    }
    if (!formats.length) formats.push(formatAt(rt, a));
  }
  const out: Record<string, unknown> = {};
  const keys = new Set(formats.flatMap((f) => Object.keys(f)));
  for (const k of keys) {
    const vals = formats.map((f) => (f as Record<string, unknown>)[k]);
    out[k] = vals.every((v) => v === vals[0]) ? vals[0] : 'mixed';
  }
  return out as CommonFormat;
}

/** 两份富文本内容和格式完全一样 */
export function sameRich(a: RichText, b: RichText): boolean {
  if (a.length !== b.length) return false;
  return a.every((p, i) => {
    const q = b[i];
    return p.list === q.list && (p.level ?? 0) === (q.level ?? 0) && p.align === q.align
      && p.runs.length === q.runs.length && p.runs.every((r, j) => r.text === q.runs[j].text && sameFormat(r, q.runs[j]));
  });
}

export { textLength };
