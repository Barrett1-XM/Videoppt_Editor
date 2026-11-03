import { child, path, type XNode } from './xml';

/**
 * 占位符：幻灯片上的标题框、正文框往往只写了文字，位置、字号、项目符号写在版式和母版的同一个占位符上。
 * 这里负责找到"同一个占位符"在版式、母版上的那个形状，供位置和文字样式一层层继承。
 */

export interface PlaceholderRef {
  type: string;
  idx?: string;
}

/** 页码、日期、页脚：放映画面上的这些由我们自己的页脚功能管，不导入 */
export const CHROME_PLACEHOLDERS: ReadonlySet<string> = new Set(['dt', 'ftr', 'sldNum', 'hdr']);

const NV_TAGS = ['p:nvSpPr', 'p:nvPicPr', 'p:nvGraphicFramePr', 'p:nvCxnSpPr', 'p:nvGrpSpPr'];

/** 形状的 p:cNvPr（id、名字、隐藏） */
export const cNvPr = (shape: XNode) => child(shape.children.find((c) => NV_TAGS.includes(c.name)), 'p:cNvPr');

/** 形状是不是占位符；是的话返回类型和编号。没写类型的占位符是"内容"占位符（obj） */
export function placeholderOf(shape: XNode): PlaceholderRef | undefined {
  const nv = shape.children.find((c) => NV_TAGS.includes(c.name));
  const ph = path(nv, 'p:nvPr/p:ph');
  if (!ph) return undefined;
  return { type: ph.attrs.type ?? 'obj', idx: ph.attrs.idx };
}

/** 标题类和正文类的占位符在母版上分别只有一个 */
function masterType(type: string): string {
  if (type === 'ctrTitle' || type === 'title') return 'title';
  if (CHROME_PLACEHOLDERS.has(type)) return type;
  return 'body';
}

const sameKind = (a: string, b: string) => a === b || (masterType(a) === 'title' && masterType(b) === 'title');

/** 在版式（或母版）的形状树里找对应的占位符：先按编号，再按类型 */
export function findPlaceholder(tree: XNode | undefined, ref: PlaceholderRef, onMaster = false): XNode | undefined {
  if (!tree) return undefined;
  const shapes = tree.children.filter((c) => c.name === 'p:sp');
  const refs = shapes.map((s) => [s, placeholderOf(s)] as const).filter((e): e is readonly [XNode, PlaceholderRef] => !!e[1]);
  if (onMaster) return refs.find(([, p]) => masterType(p.type) === masterType(ref.type))?.[0];
  if (ref.idx !== undefined) {
    const byIdx = refs.find(([, p]) => p.idx === ref.idx);
    if (byIdx) return byIdx[0];
  }
  return refs.find(([, p]) => sameKind(p.type, ref.type))?.[0];
}

/** 母版的哪一套文字样式管这个占位符 */
export function txStyleOf(ref: PlaceholderRef | undefined): 'p:titleStyle' | 'p:bodyStyle' | 'p:otherStyle' {
  if (!ref) return 'p:otherStyle';
  const t = masterType(ref.type);
  return t === 'title' ? 'p:titleStyle' : t === 'body' ? 'p:bodyStyle' : 'p:otherStyle';
}

/** 一个占位符在版式、母版上对应的形状（从具体到一般） */
export function inheritedShapes(ref: PlaceholderRef | undefined, layout: XNode | undefined, master: XNode | undefined): XNode[] {
  if (!ref) return [];
  const out: XNode[] = [];
  const onLayout = findPlaceholder(path(layout, 'p:cSld/p:spTree'), ref);
  if (onLayout) out.push(onLayout);
  const onMaster = findPlaceholder(path(master, 'p:cSld/p:spTree'), (onLayout && placeholderOf(onLayout)) || ref, true);
  if (onMaster) out.push(onMaster);
  return out;
}
