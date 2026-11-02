import { useState } from 'react';
import type { Slide } from '../../core/model/types';
import { setSlideNotes } from '../../core/commands';
import { NOTES_MAX } from '../../core/model/notes';
import { useEditorStore } from '../state/EditorContext';
import { Icon } from '../ui/Icon';
import { AiNotes } from '../ai/AiNotes';

const OPEN_KEY = 'videoppt.notesOpen';
const readOpen = () => { try { return localStorage.getItem(OPEN_KEY) !== '0'; } catch { return true; } };
const writeOpen = (open: boolean) => { try { localStorage.setItem(OPEN_KEY, open ? '1' : '0'); } catch { /* 忽略 */ } };

/**
 * 画布下面的演讲备注（和 PowerPoint 的备注栏一样）。只给演讲的人看：放映时在演讲者视图里显示，
 * 不出现在画面、缩略图和导出的视频里。连续打字算一步撤销。
 */
export function NotesPane({ slide }: { slide: Slide }) {
  const store = useEditorStore();
  const [open, setOpen] = useState(readOpen);
  const length = slide.notes?.length ?? 0;
  const toggle = () => { setOpen(!open); writeOpen(!open); };

  return (
    <section className={'notes-pane' + (open ? ' open' : '')}>
      <div className="notes-bar">
        <button type="button" className="notes-head" aria-expanded={open} onClick={toggle}>
          <Icon name="chevronDown" size={14} />
          演讲备注
          {length > 0 && <span className="notes-count">{length} 字</span>}
        </button>
        {open && <AiNotes key={slide.id} slide={slide} />}
      </div>
      {open && (
        <textarea className="notes-input" aria-label="演讲备注" maxLength={NOTES_MAX} value={slide.notes ?? ''}
          placeholder="写下这一页要讲的话。放映时打开演讲者视图就能看到，观众看不到。"
          onChange={(e) => store.dispatch(setSlideNotes(slide.id, e.target.value))} onBlur={store.sealHistory} />
      )}
    </section>
  );
}
