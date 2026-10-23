import { useEffect, useRef, useState, type ReactNode } from 'react';

/**
 * 下拉面板：点按钮打开，点外面或按 Esc 关闭。工具栏的"文件"菜单和"风格"面板都用它。
 * 默认自己管理开关；传 open / onOpenChange 时由外部控制（例如出错后重新打开显示错误）。
 */
export function Popover({ trigger, label, open: controlled, onOpenChange, children }: {
  /** 按钮里的内容 */
  trigger: ReactNode;
  /** 按钮的提示文字（鼠标悬停和读屏） */
  label: string;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  children: ReactNode;
}) {
  const [own, setOwn] = useState(false);
  const open = controlled ?? own;
  const rootRef = useRef<HTMLDivElement>(null);
  const setOpen = (v: boolean) => { setOwn(v); onOpenChange?.(v); };
  const setOpenRef = useRef(setOpen);
  setOpenRef.current = setOpen;

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => { if (!rootRef.current?.contains(e.target as Node)) setOpenRef.current(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpenRef.current(false); };
    document.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('pointerdown', onDown); window.removeEventListener('keydown', onKey); };
  }, [open]);

  return (
    <div className="popover-wrap" ref={rootRef}>
      <button className={'btn ghost' + (open ? ' pressed' : '')} title={label}
        aria-haspopup="true" aria-expanded={open} onClick={() => setOpen(!open)}>
        {trigger}
      </button>
      {open && <div className="popover">{children}</div>}
    </div>
  );
}
