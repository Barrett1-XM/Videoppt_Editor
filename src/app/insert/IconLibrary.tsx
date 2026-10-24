import { useMemo, useState } from 'react';
import { ICON_GROUPS, searchIcons } from '../../core/icons';
import { createIcon } from '../../core/objects';
import { useEditorStore } from '../state/EditorContext';
import { insertAtCenter } from '../actions/objects';
import { Modal } from '../ui/Modal';
import { Icon } from '../ui/Icon';
import { IconGlyph } from './previews';

/** 图标库：按分类浏览或搜索，点一下插入到画面中间（插入后可以改颜色、线条粗细） */
export function IconLibrary({ onClose }: { onClose: () => void }) {
  const store = useEditorStore();
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState<string | null>(null);
  const icons = useMemo(() => searchIcons(query).filter((i) => query || !group || i.category === group), [query, group]);

  const pick = (id: string) => {
    insertAtCenter(store, [createIcon(id)], '插入图标');
    onClose();
  };

  return (
    <Modal title="图标库" onClose={onClose} wide>
      <div className="icon-library">
        <label className="search-box">
          <Icon name="search" />
          <input autoFocus type="search" placeholder="搜索图标，例如：增长、用户、安全" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="搜索图标" />
        </label>
        {!query && (
          <div className="chip-row" role="tablist" aria-label="图标分类">
            <button role="tab" aria-selected={!group} className={'chip' + (!group ? ' on' : '')} onClick={() => setGroup(null)}>全部</button>
            {ICON_GROUPS.map((g) => (
              <button key={g.id} role="tab" aria-selected={group === g.id} className={'chip' + (group === g.id ? ' on' : '')} onClick={() => setGroup(g.id)}>{g.label}</button>
            ))}
          </div>
        )}
        <div className="icon-grid">
          {icons.map((i) => (
            <button key={i.id} className="icon-cell" title={i.label} onClick={() => pick(i.id)}>
              <IconGlyph icon={i.id} size={26} />
              <span>{i.label}</span>
            </button>
          ))}
          {!icons.length && <p className="hint">没有找到"{query}"，换个说法试试。</p>}
        </div>
        <p className="hint">图标来自开源图标库 Lucide（ISC 许可），可以免费商用。</p>
      </div>
    </Modal>
  );
}
