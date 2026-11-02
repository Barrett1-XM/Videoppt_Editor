import type { RichText, RunFormat } from '../../../core/model/types';
import { LIST_INDENT_EM, MARKER_EM, formatOf, listMarkers, paragraphText } from '../../../core/richtext';
import { resolveRunFont, runStyle, type ResolvedTextStyle } from '../../../core/objects';
import { fontStack } from '../../../core/fonts';
import type { LookDef } from '../../../core/looks';

/**
 * 富文本和编辑框里的网页元素之间的转换：把富文本画成可编辑的段落和文字截，
 * 光标、选区在"网页元素里的位置"和"富文本里的字符序号"之间换算。
 *
 * 结构固定为：根元素 > 每段一个 <p> > 每截文字一个 <span>（空段落里放一个 <br> 撑出光标）。
 * 每个 <span> 在 data-f 上记着自己的格式，输入法打字后从网页元素读回富文本时用（见 readDom）。
 */

export interface DomStyle {
  base: ResolvedTextStyle;
  look: LookDef;
  /** 颜色在这一页风格下的实际值（CSS） */
  color(value: string): string;
  /** 每个舞台单位多少像素（编辑框和画面里的字一样大） */
  k: number;
}

/** 一截文字的 CSS（和画面里的字同字体、同字号、同颜色） */
function runCss(f: RunFormat, s: DomStyle): Partial<CSSStyleDeclaration> {
  const rs = runStyle(s.base, f, s.look);
  const font = resolveRunFont(rs, s.look);
  const deco = [rs.underline && 'underline', rs.strike && 'line-through'].filter(Boolean).join(' ');
  return {
    fontFamily: fontStack(font.def),
    fontWeight: String(font.weight),
    fontStyle: rs.italic ? 'italic' : 'normal',
    fontSize: `${rs.size * s.k}px`,
    color: s.color(rs.color),
    textDecoration: deco || 'none',
  };
}

/** 把富文本画进编辑框（整个重画） */
export function renderDom(root: HTMLElement, rt: RichText, s: DomStyle) {
  const markers = listMarkers(rt);
  const doc = root.ownerDocument;
  root.replaceChildren(...rt.map((para, i) => {
    const p = doc.createElement('p');
    const head = para.runs[0] ? formatOf(para.runs[0]) : {};
    Object.assign(p.style, runCss(head, s));
    const em = runStyle(s.base, head, s.look).size * s.k;
    const indent = (para.level ?? 0) * LIST_INDENT_EM * em;
    p.style.paddingLeft = `${indent + (markers[i] ? MARKER_EM * em : 0)}px`;
    p.style.textAlign = para.align ?? s.base.align;
    p.style.marginBottom = i < rt.length - 1 ? `${s.base.paraSpacing * em}px` : '0';
    p.style.setProperty('--marker-w', `${MARKER_EM * em}px`);
    if (markers[i]) p.dataset.marker = markers[i]!;
    const runs = para.runs.filter((r) => r.text);
    if (!runs.length) p.append(doc.createElement('br'));
    for (const r of runs) {
      const span = doc.createElement('span');
      const f = formatOf(r);
      Object.assign(span.style, runCss(f, s));
      span.dataset.f = JSON.stringify(f);
      span.textContent = r.text;
      p.append(span);
    }
    return p;
  }));
}

/** 编辑框里的段落元素（按顺序） */
const paragraphsOf = (root: HTMLElement) => [...root.children].filter((c): c is HTMLElement => c.tagName === 'P');

/** 一个段落元素里的文字节点（按顺序） */
function textNodes(el: Node): Text[] {
  const out: Text[] = [];
  const walk = (n: Node) => {
    if (n.nodeType === Node.TEXT_NODE) out.push(n as Text);
    else n.childNodes.forEach(walk);
  };
  walk(el);
  return out;
}

/** 网页元素里的一个位置（节点 + 偏移）换成富文本里的字符序号；不在编辑框里时返回 null */
export function toOffset(root: HTMLElement, node: Node, offset: number): number | null {
  if (!root.contains(node)) return null;
  const paras = paragraphsOf(root);
  if (node === root) {
    // 落在段落之间：取那个段落的开头（或者最后一段的末尾）
    let n = 0;
    for (let i = 0; i < Math.min(offset, paras.length); i++) n += textLength(paras[i]) + 1;
    return offset >= paras.length ? Math.max(0, n - 1) : n;
  }
  let base = 0;
  for (const p of paras) {
    if (p.contains(node)) {
      // 从段首到这个位置之间的文字有多长（<br> 不算字）
      const r = root.ownerDocument.createRange();
      r.setStart(p, 0);
      r.setEnd(node, offset);
      return base + r.toString().length;
    }
    base += textLength(p) + 1;
  }
  return null;
}

const textLength = (p: HTMLElement) => textNodes(p).reduce((a, t) => a + t.data.length, 0);

/** 富文本里的字符序号换成网页元素里的位置 */
export function toDomPoint(root: HTMLElement, offset: number): { node: Node; offset: number } {
  const paras = paragraphsOf(root);
  let rest = Math.max(0, offset);
  for (let i = 0; i < paras.length; i++) {
    const p = paras[i];
    const len = textLength(p);
    if (rest <= len || i === paras.length - 1) {
      const nodes = textNodes(p);
      if (!nodes.length) return { node: p, offset: 0 };
      let r = Math.min(rest, len);
      for (const t of nodes) {
        if (r <= t.data.length) return { node: t, offset: r };
        r -= t.data.length;
      }
      const last = nodes[nodes.length - 1];
      return { node: last, offset: last.data.length };
    }
    rest -= len + 1;
  }
  return { node: root, offset: 0 };
}

/**
 * 浏览器窗口里的一点（鼠标点的位置）对应编辑框里的哪个字符序号；点在编辑框外面、浏览器不支持时返回 null。
 * 在表格里点哪一格、光标就落在点的位置，和 PowerPoint 一样。
 */
export function offsetAtPoint(root: HTMLElement, x: number, y: number): number | null {
  const doc = root.ownerDocument as Document & {
    caretPositionFromPoint?(x: number, y: number): { offsetNode: Node; offset: number } | null;
    caretRangeFromPoint?(x: number, y: number): Range | null;
  };
  const pos = doc.caretPositionFromPoint?.(x, y);
  if (pos) return toOffset(root, pos.offsetNode, pos.offset);
  const range = doc.caretRangeFromPoint?.(x, y);
  return range ? toOffset(root, range.startContainer, range.startOffset) : null;
}

/** 当前选区在编辑框里的字符序号 [起点, 终点]（起点可能大于终点：从后往前选的） */
export function readSelection(root: HTMLElement): [number, number] | null {
  const sel = root.ownerDocument.getSelection();
  if (!sel || !sel.anchorNode || !sel.focusNode) return null;
  const a = toOffset(root, sel.anchorNode, sel.anchorOffset);
  const b = toOffset(root, sel.focusNode, sel.focusOffset);
  return a === null || b === null ? null : [a, b];
}

/** 设置选区（anchor 是起点，focus 是光标所在的一端） */
export function writeSelection(root: HTMLElement, anchor: number, focus = anchor) {
  const sel = root.ownerDocument.getSelection();
  if (!sel) return;
  const a = toDomPoint(root, anchor), b = toDomPoint(root, focus);
  sel.setBaseAndExtent(a.node, a.offset, b.node, b.offset);
}

/**
 * 从编辑框读回富文本（输入法打完字以后：输入法打字时浏览器直接改了网页元素）。
 * 段落设置沿用 previous 里对应的段落（输入法不会增删段落），每截文字的格式读 <span> 上记的 data-f；
 * 浏览器新建的、不在 <span> 里的文字跟前面那截的格式（插入的字的格式之后由编辑框统一修正）。
 */
export function readDom(root: HTMLElement, previous: RichText): RichText {
  return paragraphsOf(root).map((p, i) => {
    const settings = previous[Math.min(i, previous.length - 1)] ?? { runs: [] };
    let current: RunFormat = {};
    const runs = textNodes(p).map((t) => {
      const span = t.parentElement?.closest('span[data-f]') as HTMLElement | null;
      if (span && p.contains(span)) current = JSON.parse(span.dataset.f!) as RunFormat;
      return { ...current, text: t.data.replace(/​/g, '') };
    });
    return { ...settings, runs: runs.length ? runs : settings.runs.filter((r) => !r.text) };
  });
}

/** 编辑框里的纯文字有没有和富文本对上（检查网页元素有没有被浏览器改乱） */
export function domMatches(root: HTMLElement, rt: RichText): boolean {
  const paras = paragraphsOf(root);
  return paras.length === rt.length && paras.every((p, i) => textNodes(p).map((t) => t.data).join('') === paragraphText(rt[i]));
}
