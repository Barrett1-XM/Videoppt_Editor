import type { ReactNode } from 'react';
import { Icon, type IconName } from './Icon';

/**
 * 功能区按钮的样子：上面图标、下面文字（像 PowerPoint、WPS 的功能区）。
 * 有下拉面板的按钮在文字后面带一个小箭头；mark 是图标角上的小标记（例如主题色圆点、"已设置"的小点）。
 */
export function ToolFace({ icon, label, menu, mark }: { icon: IconName; label: string; menu?: boolean; mark?: ReactNode }) {
  return (
    <>
      <span className="tool-icon">
        <Icon name={icon} size={20} />
        {mark}
      </span>
      <span className="tool-label">
        {label}
        {menu && <Icon name="chevronDown" size={11} className="tool-caret" />}
      </span>
    </>
  );
}

/** 功能区里直接执行的按钮（没有下拉面板）。有下拉面板的用 Popover，triggerClass 传 "tool"，内容用 ToolFace。 */
export function ToolButton({ icon, label, title, onClick, tone, mark }: {
  icon: IconName;
  label: string;
  /** 鼠标悬停时的说明，缺省用 label */
  title?: string;
  onClick: () => void;
  /** accent：突出显示（例如"AI 生成"） */
  tone?: 'accent';
  mark?: ReactNode;
}) {
  return (
    <button type="button" className={'tool' + (tone ? ' ' + tone : '')} title={title ?? label} onClick={onClick}>
      <ToolFace icon={icon} label={label} mark={mark} />
    </button>
  );
}

/** 功能区的一组按钮，组和组之间有分隔线；label 给读屏用 */
export function ToolGroup({ label, children }: { label: string; children: ReactNode }) {
  return <div className="tool-group" role="group" aria-label={label}>{children}</div>;
}
