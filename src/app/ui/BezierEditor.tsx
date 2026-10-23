import { useRef, type PointerEvent as ReactPointerEvent } from 'react';
import type { BezierCurve } from '../../core/model/types';

/** 画布大小（SVG 单位）和上下留白：y 可以超出 0～1（回弹），留白里能看到超出的部分 */
const SIZE = 160;
const PAD = 36;
const H = SIZE + PAD * 2;

const toX = (x: number) => x * SIZE;
const toY = (y: number) => PAD + (1 - y) * SIZE;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const r3 = (v: number) => Math.round(v * 1000) / 1000;

/**
 * 贝塞尔曲线编辑器（和 CSS cubic-bezier 相同）：拖动两个控制点调整动画的快慢变化。
 * 横轴是时间，纵轴是进度；控制点的横坐标限制在 0～1，纵坐标允许 -0.5～1.5（回弹、过冲）。
 */
export function BezierEditor({ value, onChange, onCommit }: {
  value: BezierCurve;
  onChange: (v: BezierCurve) => void;
  onCommit: () => void;
}) {
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<0 | 1 | null>(null);
  const [x1, y1, x2, y2] = value;

  const pointAt = (e: ReactPointerEvent) => {
    const r = svgRef.current!.getBoundingClientRect();
    const sx = ((e.clientX - r.left) / r.width) * SIZE;
    const sy = ((e.clientY - r.top) / r.height) * H;
    return [r3(clamp(sx / SIZE, 0, 1)), r3(clamp(1 - (sy - PAD) / SIZE, -0.5, 1.5))] as const;
  };
  const onDown = (i: 0 | 1) => (e: ReactPointerEvent<SVGCircleElement>) => {
    drag.current = i;
    (e.target as Element).setPointerCapture(e.pointerId);
  };
  const onMove = (e: ReactPointerEvent) => {
    if (drag.current === null) return;
    const [x, y] = pointAt(e);
    onChange(drag.current === 0 ? [x, y, x2, y2] : [x1, y1, x, y]);
  };
  const onUp = () => {
    if (drag.current !== null) onCommit();
    drag.current = null;
  };

  return (
    <div className="bezier">
      <svg ref={svgRef} viewBox={`0 0 ${SIZE} ${H}`} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
        role="img" aria-label={`动画曲线 cubic-bezier(${value.join(', ')})`}>
        <rect x={0} y={PAD} width={SIZE} height={SIZE} className="bz-frame" />
        <line x1={toX(0)} y1={toY(0)} x2={toX(1)} y2={toY(1)} className="bz-diag" />
        <line x1={toX(0)} y1={toY(0)} x2={toX(x1)} y2={toY(y1)} className="bz-arm" />
        <line x1={toX(1)} y1={toY(1)} x2={toX(x2)} y2={toY(y2)} className="bz-arm" />
        <path d={`M${toX(0)},${toY(0)} C${toX(x1)},${toY(y1)} ${toX(x2)},${toY(y2)} ${toX(1)},${toY(1)}`} className="bz-curve" />
        <circle cx={toX(x1)} cy={toY(y1)} r={7} className="bz-handle" onPointerDown={onDown(0)} />
        <circle cx={toX(x2)} cy={toY(y2)} r={7} className="bz-handle" onPointerDown={onDown(1)} />
      </svg>
      <code className="muted small">cubic-bezier({value.join(', ')})</code>
    </div>
  );
}
