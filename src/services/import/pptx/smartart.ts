import type { DiagramItem, DiagramLayout, DiagramObject } from '../../../core/model/types';
import type { ObjectStart, SlideScope } from './context';
import { plainOf } from './text';
import { child, kids, num, type XNode } from './xml';

/**
 * SmartArt → 智能图示。读 SmartArt 的数据模型（每个节点的文字和上下级关系），版式按 SmartArt 版式的名字
 * 对上我们的流程、循环、层级、金字塔、漏斗、四象限、韦恩图。导入后条目、版式都能继续改。
 * 除了层级图，第二级的文字并进上一级的说明里（我们的图示一条只有标题和说明）。
 */

/** SmartArt 版式名里的关键词 → 我们的版式（按顺序匹配） */
const LAYOUTS: readonly [RegExp, DiagramLayout][] = [
  [/hierarchy|orgChart/i, 'hierarchy'],
  [/pyramid/i, 'pyramid'],
  [/funnel/i, 'funnel'],
  [/venn/i, 'venn'],
  [/matrix|quadrant/i, 'matrix'],
  [/cycle|radial|circle/i, 'cycle'],
  [/chevron|arrow/i, 'chevron'],
];

export function layoutOf(name: string): DiagramLayout {
  return LAYOUTS.find(([re]) => re.test(name))?.[1] ?? 'process';
}

interface Node {
  text: string;
  children: Node[];
}

export function readDiagram(relIds: XNode | undefined, base: ObjectStart, h: number, scope: SlideScope): DiagramObject | undefined {
  const dataPath = scope.pkg.target(scope.part, relIds?.attrs['r:dm']);
  const layoutPath = scope.pkg.target(scope.part, relIds?.attrs['r:lo']);
  const model = dataPath ? scope.pkg.xml(dataPath) : undefined;
  const pts = kids(child(model, 'dgm:ptLst'), 'dgm:pt');
  const byId = new Map<string, { type: string; text: string }>();
  for (const pt of pts) byId.set(pt.attrs.modelId, { type: pt.attrs.type ?? 'node', text: plainOf(child(pt, 'dgm:t')).replace(/\s*\n\s*/g, ' ') });

  // 上下级：parOf 连接（缺省类型），按 srcOrd 排序
  const childrenOf = new Map<string, { id: string; ord: number }[]>();
  for (const c of kids(child(model, 'dgm:cxnLst'), 'dgm:cxn')) {
    if ((c.attrs.type ?? 'parOf') !== 'parOf') continue;
    const list = childrenOf.get(c.attrs.srcId) ?? [];
    list.push({ id: c.attrs.destId, ord: num(c, 'srcOrd', 0)! });
    childrenOf.set(c.attrs.srcId, list);
  }
  const build = (id: string, depth: number): Node[] => {
    if (depth > 8) return [];
    return (childrenOf.get(id) ?? [])
      .sort((a, b) => a.ord - b.ord)
      .filter((c) => byId.get(c.id)?.type === 'node')
      .map((c) => ({ text: byId.get(c.id)!.text, children: build(c.id, depth + 1) }));
  };
  const doc = pts.find((p) => p.attrs.type === 'doc')?.attrs.modelId;
  const roots = doc ? build(doc, 0) : [];
  if (!roots.length) {
    scope.report.skip('空的 SmartArt');
    return undefined;
  }

  const layoutName = layoutPath ? scope.pkg.xml(layoutPath)?.attrs.uniqueId ?? '' : '';
  const layout = layoutOf(layoutName);
  const items: DiagramItem[] = [];
  if (layout === 'hierarchy') {
    const walk = (nodes: Node[], level: number) => nodes.forEach((n) => {
      items.push(level ? { text: n.text, level } : { text: n.text });
      walk(n.children, level + 1);
    });
    walk(roots, 0);
  } else {
    for (const n of roots) {
      const detail = n.children.map((c) => c.text).filter(Boolean).join('；');
      items.push(detail ? { text: n.text, detail } : { text: n.text });
    }
  }
  scope.report.diagrams++;
  return { ...base, kind: 'diagram', h, layout, items };
}
