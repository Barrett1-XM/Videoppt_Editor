/**
 * 一行滑块：名字 + 滑块 + 数值。拖动时连续 onChange（调用方合并成一步撤销），松手 onCommit。
 */
export function SliderField({ id, label, value, min, max, step, format, onChange, onCommit }: {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  format?: (v: number) => string;
  onChange: (v: number) => void;
  onCommit: () => void;
}) {
  return (
    <label className="field inline slider-field" htmlFor={id}>
      <span className="label">{label}</span>
      <input id={id} type="range" min={min} max={max} step={step} value={value}
        onChange={(e) => onChange(Number(e.target.value))} onPointerUp={onCommit} onKeyUp={onCommit} />
      <span className="num">{format ? format(value) : value}</span>
    </label>
  );
}
