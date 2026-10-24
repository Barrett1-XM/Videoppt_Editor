import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Icon, type IconName } from './Icon';

export interface MenuItem {
  label: string;
  icon?: IconName;
  /** 快捷键提示，例如 "Ctrl+C" */
  kbd?: string;
  disabled?: boolean;
  danger?: boolean;
  run(): void;
}

/** 菜单项；'-' 是分隔线 */
export type MenuEntry = MenuItem | '-';

/** 视口边缘留白（像素），菜单不贴边 */
const EDGE = 8;

/**
 * 右键菜单：出现在鼠标位置（靠近窗口边缘时往里收），点菜单项、点外面、按 Esc、滚动时关闭。
 * 连续的分隔线、开头结尾的分隔线自动去掉，调用方按条件拼菜单时不用操心。
 */
export function ContextMenu({ x, y, entries, onClose }: { x: number; y: number; entries: readonly MenuEntry[]; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ x, y });
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useLayoutEffect(() => {
    const r = ref.current!.getBoundingClientRect();
    setPos({
      x: Math.max(EDGE, Math.min(x, window.innerWidth - r.width - EDGE)),
      y: Math.max(EDGE, Math.min(y, window.innerHeight - r.height - EDGE)),
    });
  }, [x, y]);

  useEffect(() => {
    const close = () => closeRef.current();
    const onDown = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) close(); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    document.addEventListener('pointerdown', onDown, true);
    window.addEventListener('keydown', onKey);
    window.addEventListener('blur', close);
    window.addEventListener('wheel', close, { passive: true });
    return () => {
      document.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('blur', close);
      window.removeEventListener('wheel', close);
    };
  }, []);

  const items = tidy(entries);
  return (
    <div ref={ref} className="popover menu context-menu" role="menu" style={{ left: pos.x, top: pos.y }}
      // 菜单可能放在画布这类自己处理鼠标的区域里：事件不要再冒泡给它们
      onPointerDown={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}
      onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); }}>
      {items.map((it, i) => it === '-' ? <div key={i} className="menu-sep" role="separator" /> : (
        <button key={i} role="menuitem" className={it.danger ? 'danger' : undefined} disabled={it.disabled}
          onClick={() => { onClose(); it.run(); }}>
          {it.icon ? <Icon name={it.icon} /> : <span className="ico" />}
          {it.label}
          {it.kbd && <kbd>{it.kbd}</kbd>}
        </button>
      ))}
    </div>
  );
}

function tidy(entries: readonly MenuEntry[]): MenuEntry[] {
  const out: MenuEntry[] = [];
  for (const e of entries) if (e !== '-' || (out.length && out[out.length - 1] !== '-')) out.push(e);
  while (out[out.length - 1] === '-') out.pop();
  return out;
}
