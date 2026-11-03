import type { RichText, TextParagraph, TextRun, TextStyle } from '../../../core/model/types';
import { FONTS } from '../../../core/fonts/catalog';
import { BOLD_WEIGHT, REGULAR_WEIGHT } from '../../../core/objects/text';
import { fillColor, readColor, type Rgba } from './colors';
import type { SlideScope, ThemeFonts } from './context';
import { child, num, type XNode } from './xml';

/**
 * 文字：<p:txBody> → 富文本和文字样式。
 *
 * PowerPoint 的文字格式一层层继承：文字本身 → 段落 → 形状的列表样式 → 版式、母版上同一个占位符 →
 * 母版的标题、正文样式 → 演示文稿的缺省样式。sources 按这个顺序给出各层的列表样式（lstStyle 一类，
 * 里面有 lvl1pPr～lvl9pPr），每个属性取最先写了它的那一层。
 *
 * 整个文本框取第一截文字的格式作为元素的文字样式，其余文字只记和它不同的地方，在编辑器里改样式时整体生效。
 */

export interface TextSources {
  /** 这个形状和它继承的占位符的列表样式，从具体到一般 */
  lists: (XNode | undefined)[];
  /** 母版、演示文稿的缺省文字样式（形状样式 fontRef 给的颜色、字体比它们优先） */
  defaults?: (XNode | undefined)[];
  /** 各层的 bodyPr（边距、竖直对齐、自动调整），从具体到一般 */
  bodies: (XNode | undefined)[];
  /** 形状样式里给的文字颜色（p:style/a:fontRef） */
  fontRef?: { color?: Rgba; major: boolean };
  /** 没写颜色的文字不填颜色（表格：表头、正文的颜色由表格样式决定） */
  styleColor?: boolean;
}

export interface ImportedText {
  text: RichText;
  style: TextStyle;
  /** 文字离框的边距（舞台单位）：左、上、右、下 */
  inset: [number, number, number, number];
  /** 有没有字 */
  empty: boolean;
}

/** PowerPoint 的单倍行距大约是字高的 1.2 倍 */
const SINGLE_LINE = 1.2;
/** 缺省字号 18 磅 */
const DEFAULT_SZ = 1800;
/** 文本框缺省边距：左右 0.1 英寸，上下 0.05 英寸 */
const DEFAULT_INSET = [91440, 45720, 91440, 45720];

/** 某一级段落的样式层（a:pPr 和各层的 lvlNpPr），从具体到一般；general 是缺省样式那几层 */
interface Chain {
  specific: XNode[];
  general: XNode[];
  all: XNode[];
}

function paragraphChain(p: XNode, level: number, src: TextSources): Chain {
  const tag = `a:lvl${level + 1}pPr`;
  const present = (list: (XNode | undefined)[]) => list.filter((n): n is XNode => !!n);
  const specific = present([child(p, 'a:pPr'), ...src.lists.map((l) => child(l, tag))]);
  const general = present((src.defaults ?? []).map((l) => child(l, tag)));
  return { specific, general, all: [...specific, ...general] };
}

const attrIn = (chain: readonly XNode[], attr: string) => chain.find((n) => n.attrs[attr] !== undefined)?.attrs[attr];
const childIn = (chain: readonly XNode[], names: readonly string[]) => {
  for (const n of chain) {
    const c = n.children.find((x) => names.includes(x.name));
    if (c) return c;
  }
  return undefined;
};

/** 一截文字的完整格式（已经按继承链取齐） */
interface ResolvedRun {
  text: string;
  /** 磅 */
  pt: number;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strike: boolean;
  color?: string;
  font: string;
}

interface ResolvedParagraph {
  runs: ResolvedRun[];
  /** 空段落的字号（磅），行高按它算 */
  endPt: number;
  list?: 'bullet' | 'number';
  level: number;
  align: 'left' | 'center' | 'right';
  /** 行距（以字高为单位） */
  lineHeight: number;
  /** 段后距（以字高为单位） */
  after: number;
}

/** 主题字体的引用（+mj-lt、+mn-ea……）换成真正的字体名 */
function themeFace(face: string | undefined, fonts: ThemeFonts): string | undefined {
  if (!face?.startsWith('+')) return face || undefined;
  const set = face.startsWith('+mj') ? fonts.major : fonts.minor;
  return face.endsWith('-ea') ? set.ea || set.latin : set.latin || set.ea;
}

const SERIF = /song|宋|serif|times|georgia|garamond|cambria|mincho|明朝|kai|楷|fangsong|仿宋|batang|palatino|baskerville/i;
const RUNNING = /xingkai|行楷|行书|caoshu|草书/i;

/** PowerPoint 的字体名 → 字体目录里的字体：认识的直接对上，宋体、楷体一类用思源宋体，其余用系统黑体 */
export function fontIdOf(face: string | undefined): string {
  if (!face) return 'system';
  const lower = face.toLowerCase();
  const hit = FONTS.find((f) => f.family?.toLowerCase() === lower || f.label === face);
  if (hit) return hit.id;
  if (RUNNING.test(face)) return 'zhimangxing';
  if (SERIF.test(face)) return 'noto-serif';
  return 'system';
}

/** 正文颜色（主题的文字 1） */
const TX1: XNode = { name: 'a:schemeClr', attrs: { val: 'tx1' }, children: [], text: '' };

const HAS_CJK = /[　-鿿豈-﫿]/;

function resolveRun(text: string, rPr: XNode | undefined, chain: Chain, src: TextSources, scope: SlideScope): ResolvedRun {
  const defRPr = (list: XNode[]) => list.map((pp) => child(pp, 'a:defRPr')).filter((n): n is XNode => !!n);
  const specific = [rPr, ...defRPr(chain.specific)].filter((n): n is XNode => !!n);
  const general = defRPr(chain.general);
  const rChain = [...specific, ...general];
  const theme = scope.master.theme;
  // 颜色、字体：文字自己和形状的列表样式 → 形状样式（fontRef）→ 缺省样式 → 主题的文字颜色
  const FILLS = ['a:solidFill', 'a:gradFill', 'a:noFill'];
  const fill = childIn(specific, FILLS) ?? (src.fontRef?.color ? undefined : childIn(general, FILLS));
  const color = fill ? fillColor(fill, theme) : src.fontRef?.color ?? (src.styleColor ? undefined : readColor(TX1, theme));
  const faceIn = (tag: string) => childIn(specific, [tag])?.attrs.typeface || (src.fontRef ? undefined : childIn(general, [tag])?.attrs.typeface);
  const latin = faceIn('a:latin');
  const ea = faceIn('a:ea');
  const fallback = src.fontRef?.major ? '+mj-lt' : '+mn-lt';
  const face = themeFace(HAS_CJK.test(text) ? ea || latin || fallback.replace('lt', 'ea') : latin || ea || fallback, scope.master.fonts);
  const u = attrIn(rChain, 'u');
  const strike = attrIn(rChain, 'strike');
  return {
    text,
    pt: Number(attrIn(rChain, 'sz') ?? DEFAULT_SZ) / 100,
    bold: attrIn(rChain, 'b') === '1' || attrIn(rChain, 'b') === 'true',
    italic: attrIn(rChain, 'i') === '1' || attrIn(rChain, 'i') === 'true',
    underline: !!u && u !== 'none',
    strike: !!strike && strike !== 'noStrike',
    color: color?.hex,
    font: fontIdOf(face),
  };
}

/** 行距、段距：百分比（spcPct）或固定磅值（spcPts），换成以字高为单位 */
function spacing(n: XNode | undefined, pt: number, pctUnit: number): number | undefined {
  const pct = child(n, 'a:spcPct');
  if (pct) return (num(pct, 'val', 100000)! / 100000) * pctUnit;
  const pts = child(n, 'a:spcPts');
  if (pts && pt > 0) return num(pts, 'val', 0)! / 100 / pt;
  return undefined;
}

const ALIGN: Record<string, ResolvedParagraph['align']> = { l: 'left', ctr: 'center', r: 'right', just: 'left', dist: 'center', thaiDist: 'center' };

function resolveParagraphs(body: XNode, src: TextSources, scope: SlideScope): ResolvedParagraph[] {
  const out: ResolvedParagraph[] = [];
  for (const p of body.children.filter((c) => c.name === 'a:p')) {
    const level = Math.max(0, Math.min(8, num(child(p, 'a:pPr'), 'lvl', 0)!));
    const chain = paragraphChain(p, level, src);
    const bullet = childIn(chain.all, ['a:buNone', 'a:buChar', 'a:buAutoNum', 'a:buBlip']);
    const list = bullet?.name === 'a:buAutoNum' ? 'number' : bullet && bullet.name !== 'a:buNone' ? 'bullet' : undefined;
    const align = ALIGN[attrIn(chain.all, 'algn') ?? 'l'] ?? 'left';
    const endPt = resolveRun('', child(p, 'a:endParaRPr'), chain, src, scope).pt;
    const make = (): ResolvedParagraph => ({ runs: [], endPt, list, level: Math.min(4, level), align, lineHeight: SINGLE_LINE, after: 0 });
    let cur = make();
    const lines = [cur];
    for (const c of p.children) {
      if (c.name === 'a:r' || c.name === 'a:fld') {
        const t = child(c, 'a:t')?.text ?? '';
        if (t) cur.runs.push(resolveRun(t.replace(/[\r\n\v]+/g, ' '), child(c, 'a:rPr'), chain, src, scope));
      } else if (c.name === 'a:br') {
        // 段内换行：我们的富文本换行就是分段，接着用同样的段落格式（不重复项目符号）
        cur = { ...make(), list: undefined };
        lines.push(cur);
      }
    }
    const pt = lines[0].runs[0]?.pt ?? endPt;
    const lh = spacing(childIn(chain.all, ['a:lnSpc']), pt, SINGLE_LINE);
    const after = spacing(childIn(chain.all, ['a:spcAft']), pt, SINGLE_LINE);
    if (lh !== undefined) for (const l of lines) l.lineHeight = lh;
    lines[lines.length - 1].after = after ?? 0;
    out.push(...lines);
  }
  return out;
}

/** 一截文字和元素样式不同的地方 */
function runFormat(r: ResolvedRun, base: ResolvedRun, scale: number, toUnits: (pt: number) => number): TextRun {
  const run: TextRun = { text: r.text };
  if (r.bold !== base.bold) run.bold = r.bold;
  if (r.italic !== base.italic) run.italic = r.italic;
  if (r.underline !== base.underline) run.underline = r.underline;
  if (r.strike) run.strike = true;
  if (r.color && r.color !== base.color) run.color = r.color;
  if (Math.abs(r.pt - base.pt) > 0.05) run.size = toUnits(r.pt * scale);
  if (r.font !== base.font) run.font = r.font;
  return run;
}

/** 读一个 txBody（p:txBody 或表格单元格的 a:txBody） */
export function readText(body: XNode | undefined, src: TextSources, scope: SlideScope): ImportedText {
  const bodies = [child(body, 'a:bodyPr'), ...src.bodies].filter((n): n is XNode => !!n);
  const insetAttr = ['lIns', 'tIns', 'rIns', 'bIns'];
  const inset = insetAttr.map((a, i) => scope.page.len(Number(attrIn(bodies, a) ?? DEFAULT_INSET[i]))) as ImportedText['inset'];
  const anchor = attrIn(bodies, 'anchor');
  // 文字缩小以适应：PowerPoint 存了缩小的比例
  const fit = child(child(body, 'a:bodyPr'), 'a:normAutofit');
  const scale = fit ? num(fit, 'fontScale', 100000)! / 100000 : 1;
  const lineReduce = fit ? num(fit, 'lnSpcReduction', 0)! / 100000 : 0;

  const paras = body ? resolveParagraphs(body, src, scope) : [];
  const first = paras.flatMap((p) => p.runs).find((r) => r.text.trim()) ?? paras[0]?.runs[0];
  const base: ResolvedRun = first ?? { text: '', pt: paras[0]?.endPt ?? DEFAULT_SZ / 100, bold: false, italic: false, underline: false, strike: false, font: 'system', color: undefined };
  const toUnits = (pt: number) => Math.round(scope.page.pt(pt) * 1000) / 1000;
  const firstPara = paras.find((p) => p.runs.length) ?? paras[0];

  const style: TextStyle = {
    font: base.font,
    size: toUnits(base.pt * scale),
    weight: base.bold ? BOLD_WEIGHT : REGULAR_WEIGHT,
    align: firstPara?.align ?? 'left',
    valign: anchor === 'ctr' ? 'middle' : anchor === 'b' ? 'bottom' : 'top',
    lineHeight: round2(Math.max(0.8, (firstPara?.lineHeight ?? SINGLE_LINE) * (1 - lineReduce))),
  };
  if (base.italic) style.italic = true;
  if (base.underline) style.underline = true;
  if (base.color) style.color = base.color;
  const after = paras.find((p) => p.after > 0)?.after;
  if (after) style.paraSpacing = round2(after);

  const text: RichText = paras.map((p) => {
    const para: TextParagraph = { runs: p.runs.map((r) => runFormat(r, base, scale, toUnits)) };
    if (p.list) para.list = p.list;
    if (p.level) para.level = p.level;
    if (p.align !== style.align) para.align = p.align;
    return para;
  });
  return { text, style, inset, empty: !paras.some((p) => p.runs.some((r) => r.text.trim())) };
}

const round2 = (v: number) => Math.round(v * 100) / 100;

/** 只要文字（备注、图表标题、智能图示的条目） */
export function plainOf(body: XNode | undefined): string {
  if (!body) return '';
  return body.children
    .filter((c) => c.name === 'a:p')
    .map((p) => p.children.map((c) => (c.name === 'a:br' ? '\n' : c.name === 'a:r' || c.name === 'a:fld' ? child(c, 'a:t')?.text ?? '' : '')).join(''))
    .join('\n')
    .trim();
}

/**
 * 把一段文字自己的样式折进每一截文字里，让它能放进共用另一个样式（shared）的地方：
 * 表格里各个单元格共用表格的文字样式，表头加粗、某一格字大一些这些差别要落到文字上。
 */
export function foldStyle(text: RichText, own: TextStyle, shared: TextStyle): RichText {
  const diff: Omit<TextRun, 'text'> = {};
  if (Math.abs(own.size - shared.size) > 1e-3) diff.size = own.size;
  if ((own.weight ?? 400) !== (shared.weight ?? 400)) diff.bold = (own.weight ?? 400) >= 600;
  if (!!own.italic !== !!shared.italic) diff.italic = !!own.italic;
  if (own.color && own.color !== shared.color) diff.color = own.color;
  if (own.font !== shared.font) diff.font = own.font;
  return text.map((p) => {
    const para: TextParagraph = { ...p, runs: p.runs.map((r) => ({ ...diff, ...r })) };
    if (!para.align && own.align && own.align !== (shared.align ?? 'left')) para.align = own.align;
    return para;
  });
}
