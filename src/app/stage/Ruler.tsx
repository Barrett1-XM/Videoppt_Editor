import { useEffect, useRef, type PointerEvent as ReactPointerEvent } from 'react';

/**
 * 画布边上的标尺。刻度是界面上用的像素（1920 宽的成片，和属性面板里的 X、Y 一样，从画面左上角量起），
 * 跟着画布的缩放和滚动走。从标尺上往画面里拖，就拖出一条参考线（上面的标尺拖出横线，左边的拖出竖线）。
 */

/** 主刻度间隔的候选（像素单位）：挑屏幕上至少隔 MIN_GAP 像素的最小一档 */
const STEPS = [10, 20, 50, 100, 200, 500, 1000];
const MIN_GAP = 56;

export interface RulerProps {
  /** horizontal：画面上方的标尺（量 x）；vertical：左边的标尺（量 y） */
  orientation: 'horizontal' | 'vertical';
  /** 标尺的长度（屏幕像素） */
  length: number;
  /** 标尺的厚度（屏幕像素） */
  thickness: number;
  /** 画面的起点在标尺上的位置（屏幕像素，已经减掉滚动） */
  offset: number;
  /** 画面在这个方向上的屏幕长度 */
  stageLength: number;
  /** 画面在这个方向上的像素单位长度（1920 宽的成片里是多少像素） */
  units: number;
  /** 选中的东西在这个方向上的范围（像素单位），在标尺上标出来 */
  highlight?: [number, number] | null;
  onPointerDown?: (e: ReactPointerEvent<HTMLCanvasElement>) => void;
}

/** 读主题里的颜色（标尺用画布画，不能直接写 CSS 变量） */
const cssVar = (el: Element, name: string, fallback: string) => getComputedStyle(el).getPropertyValue(name).trim() || fallback;

export function Ruler({ orientation, length, thickness, offset, stageLength, units, highlight, onPointerDown }: RulerProps) {
  const ref = useRef<HTMLCanvasElement>(null);
  const horizontal = orientation === 'horizontal';

  useEffect(() => {
    const c = ref.current;
    if (!c || length <= 0 || stageLength <= 0) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = horizontal ? length : thickness, h = horizontal ? thickness : length;
    c.width = Math.round(w * dpr);
    c.height = Math.round(h * dpr);
    const g = c.getContext('2d')!;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    const ink = cssVar(c, '--color-text-tertiary', '#888');
    const text = cssVar(c, '--color-text-secondary', '#666');
    const band = cssVar(c, '--color-accent-soft', 'rgba(61,79,240,.15)');
    const pxPerUnit = stageLength / units;
    // 画面以外的部分淡一些
    g.fillStyle = cssVar(c, '--color-ruler-off', 'rgba(0,0,0,.04)');
    if (horizontal) { g.fillRect(0, 0, Math.max(0, offset), h); g.fillRect(offset + stageLength, 0, w, h); }
    else { g.fillRect(0, 0, w, Math.max(0, offset)); g.fillRect(0, offset + stageLength, w, h); }
    if (highlight) {
      g.fillStyle = band;
      const a = offset + highlight[0] * pxPerUnit, b = offset + highlight[1] * pxPerUnit;
      if (horizontal) g.fillRect(a, 0, b - a, h);
      else g.fillRect(0, a, w, b - a);
    }
    const step = STEPS.find((s) => s * pxPerUnit >= MIN_GAP) ?? STEPS[STEPS.length - 1];
    const minor = step / (step * pxPerUnit >= 100 ? 10 : 5);
    const first = Math.ceil(-offset / pxPerUnit / minor) * minor;
    const last = (length - offset) / pxPerUnit;
    g.strokeStyle = ink;
    g.fillStyle = text;
    g.lineWidth = 1;
    g.font = '10px system-ui, sans-serif';
    g.textBaseline = 'top';
    g.beginPath();
    for (let u = first; u <= last; u += minor) {
      const v = Math.round(offset + u * pxPerUnit) + 0.5;
      const major = Math.abs(u / step - Math.round(u / step)) < 1e-6;
      const half = !major && Math.abs((u * 2) / step - Math.round((u * 2) / step)) < 1e-6;
      const len = major ? thickness * 0.55 : half ? thickness * 0.35 : thickness * 0.2;
      if (horizontal) { g.moveTo(v, h); g.lineTo(v, h - len); }
      else { g.moveTo(w, v); g.lineTo(w - len, v); }
      if (major) {
        const label = String(Math.round(u));
        if (horizontal) g.fillText(label, v + 3, 2);
        else {
          g.save();
          g.translate(2, v + 3);
          g.rotate(Math.PI / 2);
          g.fillText(label, 0, -10);
          g.restore();
        }
      }
    }
    g.stroke();
  }, [horizontal, length, thickness, offset, stageLength, units, highlight?.[0], highlight?.[1]]);

  return (
    <canvas
      ref={ref}
      className={'ruler ' + orientation}
      style={horizontal ? { width: length, height: thickness } : { width: thickness, height: length }}
      onPointerDown={onPointerDown}
      title={horizontal ? '往下拖到画面上：添加一条横的参考线' : '往右拖到画面上：添加一条竖的参考线'}
    />
  );
}
