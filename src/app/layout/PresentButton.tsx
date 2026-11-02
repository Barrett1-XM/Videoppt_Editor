import { useState } from 'react';
import { Icon, type IconName } from '../ui/Icon';
import { Popover } from '../ui/Popover';

/** 怎么放映：从当前页、从第一页，或者打开演讲者视图（从当前页） */
export type PresentMode = 'current' | 'start' | 'console';

const MODES: readonly { id: PresentMode; label: string; icon: IconName; kbd: string }[] = [
  { id: 'current', label: '从当前页放映', icon: 'play', kbd: 'F5' },
  { id: 'start', label: '从头放映', icon: 'reset', kbd: 'Shift+F5' },
  { id: 'console', label: '演讲者视图', icon: 'eye', kbd: 'Alt+F5' },
];

/** 标题栏的"放映"按钮：点主按钮从当前页放映，点旁边的箭头选其他方式 */
export function PresentButton({ onPresent }: { onPresent: (mode: PresentMode) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="split-btn">
      <button className="btn primary" onClick={() => onPresent('current')} title="从当前页开始放映（F5）">
        <Icon name="play" size={14} />放映
      </button>
      <Popover label="更多放映方式" triggerClass="btn primary split-arrow" open={open} onOpenChange={setOpen}
        trigger={<Icon name="chevronDown" size={14} />}>
        <div className="menu" role="menu">
          {MODES.map((m) => (
            <button key={m.id} role="menuitem" onClick={() => { setOpen(false); onPresent(m.id); }}>
              <Icon name={m.icon} />{m.label}<kbd>{m.kbd}</kbd>
            </button>
          ))}
          <p className="menu-note">演讲者视图：观众看放映窗口，你看备注、下一页和计时。</p>
        </div>
      </Popover>
    </div>
  );
}
