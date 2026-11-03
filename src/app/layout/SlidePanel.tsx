import { useRef, useState, type ReactNode } from 'react';
import type { Slide } from '../../core/model/types';
import { EffectCatalog } from '../../core/effects/catalog';
import { duplicateSlide, moveSlide, removeSlide, setSlidesHidden } from '../../core/commands';
import { totalDuration } from '../../core/model/queries';
import { sectionRanges } from '../../core/sections';
import { useDocument, useEditor, useEditorStore } from '../state/EditorContext';
import { useThumbnails } from '../thumbnails/useThumbnails';
import { slidesMenu } from '../actions/slides';
import { ContextMenu } from '../ui/ContextMenu';
import { Icon } from '../ui/Icon';
import { SectionHeader, useCollapsedSections } from './SectionHeader';

/**
 * 左侧页面列表：缩略图、选择、拖拽排序、上移/下移/复制/隐藏/删除；分了节时按节显示，可以折叠。
 * 右键菜单里可以从某一页开始新的一节。隐藏的页缩略图变淡、页码带斜线。
 */
export function SlidePanel({ onAdd }: { onAdd: () => void }) {
  const store = useEditorStore();
  const doc = useDocument();
  const selectedId = useEditor((s) => s.selectedId);
  const thumbs = useThumbnails(doc);
  const folded = useCollapsedSections();
  const dragId = useRef<string | null>(null);
  const [menu, setMenu] = useState<{ x: number; y: number; id: string } | null>(null);

  const card = (s: Slide, i: number) => (
    <div
      key={s.id}
      className={'scene-card' + (s.id === selectedId ? ' on' : '') + (s.hidden ? ' hidden-slide' : '')}
      onClick={() => store.select(s.id)}
      onContextMenu={(e) => { e.preventDefault(); store.select(s.id); setMenu({ x: e.clientX, y: e.clientY, id: s.id }); }}
      draggable
      onDragStart={() => { dragId.current = s.id; }}
      onDragOver={(e) => e.preventDefault()}
      onDrop={() => {
        const id = dragId.current;
        dragId.current = null;
        if (id && id !== s.id) store.dispatch(moveSlide(id, i));
      }}
    >
      <span className="scene-num" title={s.hidden ? '隐藏的页：放映时跳过' : undefined}>{i + 1}</span>
      <div className="scene-body">
        <div className="thumb">
          {thumbs[s.id] ? <img src={thumbs[s.id]} alt="" /> : <div className="thumb-empty" />}
          {s.hidden && <span className="thumb-badge" title="隐藏的页：放映时跳过"><Icon name="eyeOff" size={12} /></span>}
        </div>
        <div className="scene-meta">
          <span className="scene-name">{EffectCatalog.get(s.effect)?.name ?? s.effect}</span>
          <span className="scene-time">{s.duration}s</span>
        </div>
        <div className="card-actions" onClick={(e) => e.stopPropagation()}>
          <button title="上移（Alt+↑）" aria-label="上移" disabled={i === 0} onClick={() => store.dispatch(moveSlide(s.id, i - 1))}><Icon name="arrowUp" size={13} /></button>
          <button title="下移（Alt+↓）" aria-label="下移" disabled={i === doc.slides.length - 1} onClick={() => store.dispatch(moveSlide(s.id, i + 1))}><Icon name="arrowDown" size={13} /></button>
          <button title="复制（Ctrl+D）" aria-label="复制" onClick={() => store.dispatch(duplicateSlide(s.id))}><Icon name="copy" size={13} /></button>
          <button title={s.hidden ? '取消隐藏' : '隐藏：放映时跳过这一页'} aria-label={s.hidden ? '取消隐藏' : '隐藏'} onClick={() => store.dispatch(setSlidesHidden([s.id], !s.hidden))}>
            <Icon name={s.hidden ? 'eye' : 'eyeOff'} size={13} />
          </button>
          <button title="删除（Delete）" aria-label="删除" className="danger" onClick={() => store.dispatch(removeSlide(s.id))} disabled={doc.slides.length <= 1}><Icon name="trash" size={13} /></button>
        </div>
      </div>
    </div>
  );

  const ranges = sectionRanges(doc);
  let list: ReactNode;
  if (!ranges.length) list = doc.slides.map(card);
  else {
    list = ranges.map((r) => (
      <div key={r.section.id} className="scene-section">
        <SectionHeader section={r.section} count={r.to - r.from} compact />
        {!folded.has(r.section.id) && doc.slides.slice(r.from, r.to).map((s, k) => card(s, r.from + k))}
      </div>
    ));
  }

  return (
    <aside className="scenes" aria-label="页面">
      <div className="panel-head">
        <span className="panel-head-title">页面</span>
        <span className="panel-head-meta">{doc.slides.length} 页 · {Math.round(totalDuration(doc))} 秒</span>
      </div>
      <div className="scene-list">{list}</div>
      <div className="panel-foot">
        <button className="btn add-scene" onClick={onAdd}><Icon name="plus" />新建页面</button>
      </div>
      {menu && <ContextMenu x={menu.x} y={menu.y} entries={slidesMenu(store, [menu.id])} onClose={() => setMenu(null)} />}
    </aside>
  );
}
