import { useEffect, useRef, useState } from 'react';
import { canvasEyedropper, useCanvasEyedropper } from '../state/eyedropper';
import type { StageControls } from './controls';

/**
 * 画布取色（浏览器没有 EyeDropper 时的退回方式）：盖在画布上的一层，十字光标旁边跟着一个色块和色值，
 * 点一下吸这一点的颜色；按 Esc 或点到画布外面取消。
 *
 * 画布不保留绘图缓冲，所以颜色在 Stage 画完一帧的回调里读（同一个任务里还读得到），鼠标动了就请求重画一帧。
 */
export function EyedropperLayer({ controls }: { controls: StageControls }) {
  const active = useCanvasEyedropper();
  const layer = useRef<HTMLDivElement>(null);
  const at = useRef<{ u: number; v: number; x: number; y: number } | null>(null);
  const clicked = useRef(false);
  const [probe, setProbe] = useState<{ x: number; y: number; hex: string } | null>(null);

  useEffect(() => {
    if (!active) { setProbe(null); return; }
    clicked.current = false;
    controls.freezeForEditing();
    const off = controls.onFrame(() => {
      const p = at.current;
      const engine = controls.engine();
      if (!p || !engine) return;
      const hex = engine.samplePixel(p.u, p.v);
      if (clicked.current) canvasEyedropper.finish(hex);
      else setProbe({ x: p.x, y: p.y, hex });
    });
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      canvasEyedropper.finish(null);
    };
    const onOutside = (e: PointerEvent) => {
      if (!layer.current?.contains(e.target as Node)) canvasEyedropper.finish(null);
    };
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('pointerdown', onOutside, true);
    return () => {
      off();
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('pointerdown', onOutside, true);
    };
  }, [active, controls]);

  if (!active) return null;

  const track = (e: React.PointerEvent) => {
    const b = layer.current!.getBoundingClientRect();
    at.current = { u: (e.clientX - b.left) / b.width, v: (e.clientY - b.top) / b.height, x: e.clientX - b.left, y: e.clientY - b.top };
    controls.invalidate();
  };

  return (
    <div ref={layer} className="eyedropper-layer" role="application" aria-label="点画面吸取颜色，Esc 取消"
      onPointerMove={track}
      onPointerDown={(e) => { e.preventDefault(); e.stopPropagation(); track(e); clicked.current = true; }}>
      {probe && (
        <div className="eyedropper-probe" style={{ left: probe.x, top: probe.y }}>
          <span className="swatch" style={{ background: probe.hex }} />
          <span className="eyedropper-hex">{probe.hex}</span>
        </div>
      )}
      <div className="eyedropper-hint">点一下吸取颜色 · Esc 取消</div>
    </div>
  );
}
