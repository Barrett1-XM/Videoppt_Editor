/**
 * 很小的 XML 解析器，只为读 Office 文件：元素、属性、文字，命名空间前缀原样保留（p:sp、a:t）。
 * 不用浏览器的 DOMParser，这样单元测试（Node）里也能跑，结果也更好遍历。
 */

export interface XNode {
  name: string;
  attrs: Record<string, string>;
  children: XNode[];
  /** 直接包含的文字（实体已解码） */
  text: string;
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

export function decodeEntities(s: string): string {
  if (!s.includes('&')) return s;
  return s.replace(/&(#x[0-9a-fA-F]+|#\d+|\w+);/g, (m, e: string) => {
    if (e[0] === '#') {
      const code = e[1] === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : m;
    }
    return ENTITIES[e] ?? m;
  });
}

const ATTR = /([\w:.-]+)\s*=\s*("([^"]*)"|'([^']*)')/g;

/** 解析一个 XML 文档，返回根元素 */
export function parseXml(src: string): XNode {
  const root: XNode = { name: '#document', attrs: {}, children: [], text: '' };
  const stack: XNode[] = [root];
  let i = 0;
  const n = src.length;
  while (i < n) {
    const lt = src.indexOf('<', i);
    if (lt < 0) break;
    if (lt > i) stack[stack.length - 1].text += decodeEntities(src.slice(i, lt));
    if (src.startsWith('<?', lt)) { i = src.indexOf('?>', lt) + 2; continue; }
    if (src.startsWith('<!--', lt)) { i = src.indexOf('-->', lt) + 3; continue; }
    if (src.startsWith('<![CDATA[', lt)) {
      const end = src.indexOf(']]>', lt);
      stack[stack.length - 1].text += src.slice(lt + 9, end);
      i = end + 3;
      continue;
    }
    if (src.startsWith('<!', lt)) { i = src.indexOf('>', lt) + 1; continue; }
    const gt = src.indexOf('>', lt);
    if (gt < 0) break;
    if (src[lt + 1] === '/') {
      if (stack.length > 1) stack.pop();
      i = gt + 1;
      continue;
    }
    const selfClose = src[gt - 1] === '/';
    const body = src.slice(lt + 1, selfClose ? gt - 1 : gt);
    const sp = body.search(/\s/);
    const name = sp < 0 ? body : body.slice(0, sp);
    const node: XNode = { name, attrs: {}, children: [], text: '' };
    if (sp >= 0) for (const m of body.slice(sp).matchAll(ATTR)) node.attrs[m[1]] = decodeEntities(m[3] ?? m[4] ?? '');
    stack[stack.length - 1].children.push(node);
    if (!selfClose) stack.push(node);
    i = gt + 1;
  }
  return root.children[0] ?? root;
}

/** 第一个叫 name 的子元素 */
export const child = (n: XNode | undefined, name: string): XNode | undefined => n?.children.find((c) => c.name === name);
/** 所有叫 name 的子元素 */
export const kids = (n: XNode | undefined, name: string): XNode[] => n?.children.filter((c) => c.name === name) ?? [];
/** 按路径一层层往下找：path('p:cSld/p:spTree') */
export function path(n: XNode | undefined, p: string): XNode | undefined {
  let cur = n;
  for (const seg of p.split('/')) cur = child(cur, seg);
  return cur;
}
/** 子树里第一个叫 name 的元素（深度优先） */
export function find(n: XNode | undefined, name: string): XNode | undefined {
  if (!n) return undefined;
  for (const c of n.children) {
    if (c.name === name) return c;
    const hit = find(c, name);
    if (hit) return hit;
  }
  return undefined;
}
/** 子树里所有叫 name 的元素 */
export function findAll(n: XNode | undefined, name: string, out: XNode[] = []): XNode[] {
  if (!n) return out;
  for (const c of n.children) {
    if (c.name === name) out.push(c);
    findAll(c, name, out);
  }
  return out;
}
/** 数字属性；没有或不是数字时返回 fallback */
export function num(n: XNode | undefined, attr: string, fallback?: number): number | undefined {
  const v = n?.attrs[attr];
  if (v === undefined) return fallback;
  const x = Number(v);
  return Number.isFinite(x) ? x : fallback;
}
/** 布尔属性："1" / "true" */
export const flag = (n: XNode | undefined, attr: string) => n?.attrs[attr] === '1' || n?.attrs[attr] === 'true';
