import { createShape, SHAPES, shapePath } from '../../core/objects';
import { findIcon } from '../../core/icons';

/**
 * 形状、图标的小预览（菜单、图标库、图层列表里用）。几何直接来自 core，和画面里画出来的是同一份。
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
