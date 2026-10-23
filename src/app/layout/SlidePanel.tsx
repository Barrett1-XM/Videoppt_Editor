import { useRef } from 'react';
import { EffectCatalog } from '../../core/effects/catalog';
import { duplicateSlide, moveSlide, removeSlide } from '../../core/commands';
import { totalDuration } from '../../core/model/queries';
import { useDocument, useEditor, useEditorStore } from '../state/EditorContext';
import { useThumbnails } from '../thumbnails/useThumbnails';
import { Icon } from '../ui/Icon';

/** 左侧页面列表：缩略图、选择、拖拽排序、上移/下移/复制/删除 */
export function SlidePanel({ onAdd }: { onAdd: () => void }) {
  const store = useEditorStore();
  const doc = useDocument();
  const selectedId = useEditor((s) => s.selectedId);
  const thumbs = useThumbnails(doc);
  const dragId = useRef<string | null>(null);

  return (
    <aside className="scenes" aria-label="页面">
      <div className="panel-head">
        <span className="panel-head-title">页面</span>
        <span className="panel-head-meta">{doc.slides.length} 页 · {Math.round(totalDuration(doc))} 秒</span>
      </div>
      <div className="scene-list">
        {doc.slides.map((s, i) => (
          <div
            key={s.id}
            className={'scene-card' + (s.id === selectedId ? ' on' : '')}
            onClick={() => store.select(s.id)}
            draggable
            onDragStart={() => { dragId.current = s.id; }}
            onDragOver={(e) => e.preventDefault()}
            onDrop={() => {
              const id = dragId.current;
              dragId.current = null;
              if (id && id !== s.id) store.dispatch(moveSlide(id, i));
            }}
          >
            <span className="scene-num">{i + 1}</span>
            <div className="scene-body">
              <div className="thumb">{thumbs[s.id] ? <img src={thumbs[s.id]} alt="" /> : <div className="thumb-empty" />}</div>
              <div className="scene-meta">
                <span className="scene-name">{EffectCatalog.get(s.effect)?.name ?? s.effect}</span>
                <span className="scene-time">{s.duration}s</span>
              </div>
              <div className="card-actions" onClick={(e) => e.stopPropagation()}>
                <button title="上移（Alt+↑）" aria-label="上移" disabled={i === 0} onClick={() => store.dispatch(moveSlide(s.id, i - 1))}><Icon name="arrowUp" size={13} /></button>
                <button title="下移（Alt+↓）" aria-label="下移" disabled={i === doc.slides.length - 1} onClick={() => store.dispatch(moveSlide(s.id, i + 1))}><Icon name="arrowDown" size={13} /></button>
                <button title="复制（Ctrl+D）" aria-label="复制" onClick={() => store.dispatch(duplicateSlide(s.id))}><Icon name="copy" size={13} /></button>
                <button title="删除（Delete）" aria-label="删除" className="danger" onClick={() => store.dispatch(removeSlide(s.id))} disabled={doc.slides.length <= 1}><Icon name="trash" size={13} /></button>
              </div>
            </div>
          </div>
        ))}
      </div>
      <div className="panel-foot">
        <button className="btn add-scene" onClick={onAdd}><Icon name="plus" />添加一页</button>
      </div>
    </aside>
  );
}
