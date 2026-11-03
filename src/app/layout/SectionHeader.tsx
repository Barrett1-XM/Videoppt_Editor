import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { Section } from '../../core/model/types';
import { renameSection } from '../../core/commands';
import { useEditorStore } from '../state/EditorContext';
import { sectionMenu, sectionRename } from '../actions/slides';
import { ContextMenu } from '../ui/ContextMenu';
import { Icon } from '../ui/Icon';

/**
 * 页面列表、页面浏览里一节的标题行：折叠 / 展开、节名（双击或菜单里"重命名"直接改）、页数、更多操作。
 * 折叠状态两个视图共用，只是界面状态，不进文档。
 */

let collapsed: ReadonlySet<string> = new Set();
const listeners = new Set<() => void>();
export const sectionFolds = {
  get: () => collapsed,
  toggle(id: string) {
    const next = new Set(collapsed);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    collapsed = next;
    listeners.forEach((l) => l());
  },
  subscribe(fn: () => void) {
    listeners.add(fn);
    return () => { listeners.delete(fn); };
  },
};

export function useCollapsedSections(): ReadonlySet<string> {
  return useSyncExternalStore(sectionFolds.subscribe, sectionFolds.get);
}

export function SectionHeader({ section, count, compact }: { section: Section; count: number; compact?: boolean }) {
  const store = useEditorStore();
  const folded = useCollapsedSections().has(section.id);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(section.name);
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const start = () => { setName(section.name); setEditing(true); };
    if (sectionRename.take(section.id)) start();
    return sectionRename.subscribe((id) => { if (sectionRename.take(section.id) && id === section.id) start(); });
  }, [section.id, section.name]);
  useEffect(() => {
    if (editing) { input.current?.focus(); input.current?.select(); }
  }, [editing]);

  const commit = () => {
    setEditing(false);
    store.dispatch(renameSection(section.id, name));
    store.sealHistory();
  };

  return (
    <div className={'section-head' + (compact ? ' compact' : '') + (folded ? ' folded' : '')}
      onContextMenu={(e) => { e.preventDefault(); setMenu({ x: e.clientX, y: e.clientY }); }}>
      <button className="section-fold" aria-expanded={!folded} aria-label={folded ? '展开这一节' : '折叠这一节'} onClick={() => sectionFolds.toggle(section.id)}>
        <Icon name="chevronDown" size={12} />
      </button>
      {editing ? (
        <input ref={input} className="section-name-input" value={name} maxLength={40} aria-label="节名"
          onChange={(e) => setName(e.target.value)} onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') commit();
            if (e.key === 'Escape') { e.stopPropagation(); setEditing(false); }
          }} />
      ) : (
        <span className="section-name" title="双击改名" onDoubleClick={() => { setName(section.name); setEditing(true); }}>{section.name}</span>
      )}
      <span className="section-count">{count} 页</span>
      <button className="section-more" aria-label="节的更多操作" onClick={(e) => setMenu({ x: e.clientX, y: e.clientY })}>
        <Icon name="grip" size={12} />
      </button>
      {menu && <ContextMenu x={menu.x} y={menu.y} entries={sectionMenu(store, section.id)} onClose={() => setMenu(null)} />}
    </div>
  );
}
