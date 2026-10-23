import { useEffect, useState } from 'react';

/**
 * 数字输入框：输入过程中允许 "-"、"1." 这样的中间状态，只有能解析成数字时才提交。
 * 失去焦点时显示回真实的值。
 */
export function NumberInput({ id, value, step, digits = 2, onChange, onCommit }: {
  id?: string;
  value: number;
  step?: number;
  /** 显示几位小数 */
  digits?: number;
  onChange: (v: number) => void;
  onCommit?: () => void;
}) {
  const shown = String(Number(value.toFixed(digits)));
  const [draft, setDraft] = useState(shown);
  const [editing, setEditing] = useState(false);
  useEffect(() => { if (!editing) setDraft(shown); }, [shown, editing]);

  return (
    <input
      id={id} type="number" step={step} value={editing ? draft : shown}
      onFocus={() => { setEditing(true); setDraft(shown); }}
      onChange={(e) => {
        setDraft(e.target.value);
        const v = e.target.valueAsNumber;
        if (Number.isFinite(v)) onChange(v);
      }}
      onBlur={() => { setEditing(false); onCommit?.(); }}
    />
  );
}
