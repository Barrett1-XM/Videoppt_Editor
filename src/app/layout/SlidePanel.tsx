import { useRef } from 'react';
import { EffectCatalog } from '../../core/effects/catalog';
import { duplicateSlide, moveSlide, removeSlide } from '../../core/commands';
import { totalDuration } from '../../core/model/queries';
import { useDocument, useEditor, useEditorStore } from '../state/EditorContext';
import { useThumbnails } from '../thumbnails/useThumbnails';

/** 左侧页面列表：缩略图、选择、拖拽排序、上移/下移/复制/删除 */
export function SlidePanel({ onAdd }: { onAdd: () => void }) {
  const store = useEditorStore();
  const doc = useDocument();
  const selectedId = useEditor((s) => s.selectedId);
  const thumbs = useThumbnails(doc);
  const dragId = useRef<string | null>(null);

  return (
    <aside className="scenes">
      <div className="scenes-head">{doc.slides.length} 页 · {Math.round(totalDuration(doc))} 秒</div>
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
            <div className="num">{i + 1}</div>
            <div className="thumb">{thumbs[s.id] ? <img src={thumbs[s.id]} alt="" /> : <div className="thumb-empty" />}</div>
            <div className="meta">
              <span className="tag">{EffectCatalog.get(s.effect)?.name ?? s.effect}</span>
              <span className="muted">{s.duration}s</span>
            </div>
            <div className="card-actions" onClick={(e) => e.stopPropagation()}>
              <button title="上移（Alt+↑）" onClick={() => store.dispatch(moveSlide(s.id, i - 1))}>↑</button>
              <button title="下移（Alt+↓）" onClick={() => store.dispatch(moveSlide(s.id, i + 1))}>↓</button>
              <button title="复制（Ctrl+D）" onClick={() => store.dispatch(duplicateSlide(s.id))}>⧉</button>
              <button title="删除（Delete）" onClick={() => store.dispatch(removeSlide(s.id))} disabled={doc.slides.length <= 1}>✕</button>
            </div>
          </div>
        ))}
        <button className="add-scene" onClick={onAdd}>＋ 添加一页</button>
      </div>
    </aside>
  );
}
