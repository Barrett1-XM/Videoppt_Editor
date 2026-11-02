import type { ChartType, DiagramLayout } from '../../core/model/types';
import { DIAGRAM_LAYOUTS, createShape, layoutDiagram, SHAPES, shapePath, type DiagramLink, type DiagramNode } from '../../core/objects';
import { findIcon } from '../../core/icons';

/**
 * 形状、图标、图表种类、图示版式的小预览（菜单、图标库、图层列表里用）。几何直接来自 core，和画面里画出来的是同一份。
 */

/** 预览画布 24 × 24，形状按插入时的默认比例放在中间 */
const BOX = 24, FIT = 20;

const SHAPE_PREVIEWS = new Map(SHAPES.map((s) => {
  const o = createShape(s.id);
  const k = FIT / Math.max(o.w, o.h);
  const w = o.w * k, h = o.h * k;
  return [s.id, { d: shapePath(s.id, w, h, o.radius === undefined ? undefined : o.radius * k), x: (BOX - w) / 2, y: (BOX - h) / 2, evenodd: s.fillRule === 'evenodd' }];
}));

export function ShapePreview({ shape, size = 24 }: { shape: string; size?: number }) {
  const p = SHAPE_PREVIEWS.get(shape);
  return (
    <svg width={size} height={size} viewBox={`0 0 ${BOX} ${BOX}`} aria-hidden="true">
      {p && <path d={p.d} transform={`translate(${p.x} ${p.y})`} fill="currentColor" fillRule={p.evenodd ? 'evenodd' : 'nonzero'} />}
    </svg>
  );
}

export function IconGlyph({ icon, size = 24 }: { icon: string; size?: number }) {
  const info = findIcon(icon);
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {info?.paths.map((d, i) => <path key={i} d={d} />)}
    </svg>
  );
}

/** 图表种类的小图标（插入菜单、图表面板里用） */
export function ChartPreview({ chart, size = 24 }: { chart: ChartType; size?: number }) {
  const common = { width: size, height: size, viewBox: '0 0 24 24', 'aria-hidden': true } as const;
  switch (chart) {
    case 'column':
      return <svg {...common} fill="currentColor"><rect x="3" y="12" width="4" height="9" rx="1" /><rect x="10" y="6" width="4" height="15" rx="1" /><rect x="17" y="9" width="4" height="12" rx="1" opacity=".55" /></svg>;
    case 'bar':
      return <svg {...common} fill="currentColor"><rect x="3" y="3" width="12" height="4" rx="1" /><rect x="3" y="10" width="18" height="4" rx="1" /><rect x="3" y="17" width="9" height="4" rx="1" opacity=".55" /></svg>;
    case 'line':
      return <svg {...common} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M3 18 L9 11 L14 14 L21 5" /><path d="M3 21 H21" opacity=".4" /></svg>;
    case 'area':
      return <svg {...common}><path d="M3 18 L9 10 L14 13 L21 5 V21 H3 Z" fill="currentColor" opacity=".35" /><path d="M3 18 L9 10 L14 13 L21 5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinejoin="round" /></svg>;
    case 'pie':
      return <svg {...common} fill="currentColor"><path d="M12 3 A9 9 0 1 1 3 12 H12 Z" opacity=".55" /><path d="M12 3 V12 H3 A9 9 0 0 1 12 3 Z" /></svg>;
    case 'donut':
      return <svg {...common} fill="none" stroke="currentColor" strokeWidth={4.5}><circle cx="12" cy="12" r="7" opacity=".55" /><path d="M12 5 A7 7 0 0 1 19 12" /></svg>;
  }
}

/** 图示版式的预览：用版式的示例条目和插入时的比例算出真实的几何，缩进 W × H 的画布 */
const DIAGRAM_W = 48, DIAGRAM_H = 30;

const DIAGRAM_PREVIEWS = new Map(DIAGRAM_LAYOUTS.map((l) => {
  const [w, h] = l.size;
  const k = Math.min((DIAGRAM_W - 4) / w, (DIAGRAM_H - 4) / h);
  const geo = layoutDiagram({ layout: l.id, items: l.sample, w: w * k, h: h * k });
  return [l.id, { geo, dx: (DIAGRAM_W - w * k) / 2, dy: (DIAGRAM_H - h * k) / 2 }];
}));

function previewNode(n: DiagramNode, i: number) {
  const b = n.box;
  const opacity = n.translucent ? 0.45 : 1 - (i % 4) * 0.18;
  switch (n.shape) {
    case 'rect': return <rect key={i} x={b.x} y={b.y} width={b.w} height={b.h} rx={n.radius ?? 0} fill="currentColor" opacity={opacity} />;
    case 'circle': return <circle key={i} cx={b.x + b.w / 2} cy={b.y + b.h / 2} r={b.w / 2} fill="currentColor" opacity={opacity} />;
    case 'poly': return <polygon key={i} points={(n.points ?? []).map((p) => p.join(',')).join(' ')} fill="currentColor" opacity={opacity} />;
  }
}

function previewLink(l: DiagramLink, i: number) {
  if (l.kind === 'line') return <polyline key={i} points={l.points.map((p) => p.join(',')).join(' ')} fill="none" stroke="currentColor" strokeWidth={1} opacity={0.6} />;
  const [cx, cy] = l.center;
  const p = (a: number) => `${cx + l.r * Math.cos(a)} ${cy + l.r * Math.sin(a)}`;
  return <path key={i} d={`M${p(l.from)} A${l.r} ${l.r} 0 0 1 ${p(l.to)}`} fill="none" stroke="currentColor" strokeWidth={1} opacity={0.6} />;
}

export function DiagramPreview({ layout, width = DIAGRAM_W }: { layout: DiagramLayout; width?: number }) {
  const p = DIAGRAM_PREVIEWS.get(layout);
  return (
    <svg width={width} height={(width * DIAGRAM_H) / DIAGRAM_W} viewBox={`0 0 ${DIAGRAM_W} ${DIAGRAM_H}`} aria-hidden="true">
      {p && (
        <g transform={`translate(${p.dx} ${p.dy})`}>
          {p.geo.links.map(previewLink)}
          {p.geo.nodes.map(previewNode)}
        </g>
      )}
    </svg>
  );
}
