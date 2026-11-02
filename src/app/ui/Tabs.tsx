import { useState, type KeyboardEvent } from 'react';

export interface TabDef<T extends string> {
  id: T;
  label: string;
}

/**
 * 面板顶部的一排标签（属性面板的"设计 / 动画 / 图层"）。只画标签本身，内容由使用者按 value 渲染。
 * 键盘：左右方向键切换（读屏按 tablist 读）。
 */
export function Tabs<T extends string>({ tabs, value, onChange, label, className }: {
  tabs: readonly TabDef<T>[];
  value: T;
  onChange: (id: T) => void;
  /** 读屏用的名字 */
  label: string;
  className?: string;
}) {
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    e.stopPropagation(); // 不要让方向键同时切换页面
    const i = tabs.findIndex((t) => t.id === value);
    const next = tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
    onChange(next.id);
    e.currentTarget.querySelector<HTMLButtonElement>(`[data-tab="${next.id}"]`)?.focus();
  };
  return (
    <div className={'panel-tabs' + (className ? ' ' + className : '')} role="tablist" aria-label={label} onKeyDown={onKey}>
      {tabs.map((t) => (
        <button key={t.id} type="button" role="tab" data-tab={t.id} aria-selected={t.id === value} tabIndex={t.id === value ? 0 : -1}
          className={'panel-tab' + (t.id === value ? ' on' : '')} onClick={() => onChange(t.id)}>
          {t.label}
        </button>
      ))}
    </div>
  );
}

/**
 * 记住上次选的标签（存在这台电脑的浏览器里，只是界面偏好）。读写失败（无痕模式等）时就用默认值。
 */
export function useStoredTab<T extends string>(key: string, ids: readonly T[], fallback: T): [T, (id: T) => void] {
  const storageKey = 'vppt.tab.' + key;
  const [value, setValue] = useState<T>(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      return ids.includes(saved as T) ? (saved as T) : fallback;
    } catch {
      return fallback;
    }
  });
  const set = (id: T) => {
    setValue(id);
    try { localStorage.setItem(storageKey, id); } catch { /* 存不了就只在这次打开时记住 */ }
  };
  return [value, set];
}
