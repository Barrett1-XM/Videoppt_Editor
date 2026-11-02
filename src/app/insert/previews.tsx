import type { ChartType } from '../../core/model/types';
import { createShape, SHAPES, shapePath } from '../../core/objects';
import { findIcon } from '../../core/icons';

/**
 * 形状、图标、图表种类的小预览（菜单、图标库、图层列表里用）。几何直接来自 core，和画面里画出来的是同一份。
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
