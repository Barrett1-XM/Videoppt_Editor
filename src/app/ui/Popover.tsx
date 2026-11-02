import { useRef, useState, type ReactNode } from 'react';
import { useDismiss } from './useDismiss';

/**
 * 下拉面板：点按钮打开，点外面或按 Esc 关闭。功能区的插入工具、"文件"菜单和"风格"面板都用它。
 * 默认自己管理开关；传 open / onOpenChange 时由外部控制（例如出错后重新打开显示错误）。
 */
export function Popover({ trigger, triggerClass = 'btn ghost', align = 'end', label, open: controlled, onOpenChange, children }: {
  /** 按钮里的内容 */
  trigger: ReactNode;
  /** 按钮的样式，缺省是透明按钮；功能区里用 "tool"，标题栏里用 "titlebar-btn" */
  triggerClass?: string;
  /** 面板和按钮哪一边对齐：start = 左边（靠左的工具），end = 右边（缺省，靠右的按钮） */
  align?: 'start' | 'end';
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
  useDismiss(rootRef, open, () => setOpen(false));

  return (
    <div className="popover-wrap" ref={rootRef}>
      <button className={triggerClass + (open ? ' pressed' : '')} title={label} aria-label={label}
        aria-haspopup="true" aria-expanded={open} onClick={() => setOpen(!open)}>
        {trigger}
      </button>
      {open && <div className={'popover' + (align === 'start' ? ' align-start' : '')}>{children}</div>}
    </div>
  );
}
