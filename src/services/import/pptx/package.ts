import { find, kids, num, parseXml, path, type XNode } from './xml';

/**
 * 一个 .pptx 包：按路径取 XML 和二进制部件，解析关系（rels），解析主题颜色。
 * 路径都是包内的绝对路径，不带开头的斜杠（ppt/slides/slide1.xml）。
 */

export interface Rel {
  type: string;
  /** 解析好的包内路径；外部链接时是原样的地址 */
  target: string;
  external: boolean;
}

/** 关系类型的最后一段（…/relationships/slideLayout → slideLayout） */
const relKind = (type: string) => type.slice(type.lastIndexOf('/') + 1);

/** 包内相对路径 → 绝对路径 */
export function resolvePath(base: string, target: string): string {
  if (target.startsWith('/')) return target.slice(1);
  const parts = base.split('/').slice(0, -1);
  for (const seg of target.split('/')) {
    if (seg === '..') parts.pop();
    else if (seg && seg !== '.') parts.push(seg);
  }
  return parts.join('/');
}

export class PptxPackage {
  private readonly xmlCache = new Map<string, XNode | undefined>();
  private readonly relCache = new Map<string, Map<string, Rel>>();
  private readonly decoder = new TextDecoder();

  constructor(readonly files: ReadonlyMap<string, Uint8Array>) {}

  has(p: string) {
    return this.files.has(p);
  }

  bytes(p: string): Uint8Array | undefined {
    return this.files.get(p);
  }

  xml(p: string): XNode | undefined {
    if (!this.xmlCache.has(p)) {
      const b = this.files.get(p);
      this.xmlCache.set(p, b ? parseXml(this.decoder.decode(b)) : undefined);
    }
    return this.xmlCache.get(p);
  }

  /** 一个部件的关系表：rId → 关系 */
  rels(part: string): Map<string, Rel> {
    let hit = this.relCache.get(part);
    if (hit) return hit;
    hit = new Map();
    const i = part.lastIndexOf('/');
    const relsPath = `${part.slice(0, i + 1)}_rels/${part.slice(i + 1)}.rels`;
    for (const r of kids(this.xml(relsPath), 'Relationship')) {
      const external = r.attrs.TargetMode === 'External';
      hit.set(r.attrs.Id, { type: relKind(r.attrs.Type ?? ''), target: external ? r.attrs.Target : resolvePath(part, r.attrs.Target ?? ''), external });
    }
    this.relCache.set(part, hit);
    return hit;
  }

  /** 第一个某种类型的关系指向的部件 */
  relOfType(part: string, kind: string): string | undefined {
    for (const r of this.rels(part).values()) if (r.type === kind && !r.external) return r.target;
    return undefined;
  }

  /** 按 rId 找部件路径 */
  target(part: string, rId: string | undefined): string | undefined {
    const r = rId ? this.rels(part).get(rId) : undefined;
    return r && !r.external ? r.target : undefined;
  }

  /** 演示文稿主部件 */
  get presentationPath(): string {
    for (const r of kids(this.xml('_rels/.rels'), 'Relationship')) {
      if (relKind(r.attrs.Type ?? '') === 'officeDocument') return resolvePath('', r.attrs.Target ?? '');
    }
    return 'ppt/presentation.xml';
  }

  /** 页面大小（EMU） */
  slideSize(): { cx: number; cy: number } {
    const sz = path(this.xml(this.presentationPath), 'p:sldSz');
    return { cx: num(sz, 'cx', 12192000)!, cy: num(sz, 'cy', 6858000)! };
  }

  /** 按放映顺序的幻灯片部件路径 */
  slidePaths(): string[] {
    const pres = this.presentationPath;
    const list = path(this.xml(pres), 'p:sldIdLst');
    return kids(list, 'p:sldId').map((s) => this.target(pres, s.attrs['r:id'])).filter((p): p is string => !!p && this.has(p));
  }

  /** 文档标题（docProps/core.xml 的 dc:title） */
  title(): string | undefined {
    const t = find(this.xml('docProps/core.xml'), 'dc:title')?.text.trim();
    return t || undefined;
  }
}
