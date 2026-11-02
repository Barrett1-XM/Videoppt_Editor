import { useEffect, type ReactNode } from 'react';
import { Icon } from './Icon';

/**
 * 对话框。docked：停靠在窗口底部、背后不模糊，边改边能看到画面（例如编辑图表数据时图表实时变化）。
 */
export function Modal({ title, children, onClose, wide, docked }: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  wide?: boolean;
  docked?: boolean;
}) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className={'modal-back' + (docked ? ' docked' : '')} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={'modal' + (wide ? ' wide' : '')} role="dialog" aria-label={title}>
        <div className="modal-head">
          <h3>{title}</h3>
          <button className="icon-btn" onClick={onClose} aria-label="关闭"><Icon name="close" size={18} /></button>
        </div>
        {children}
      </div>
    </div>
  );
}
