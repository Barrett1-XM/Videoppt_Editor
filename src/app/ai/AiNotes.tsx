import { useState } from 'react';
import { setSlideNotes } from '../../core/commands';
import { indexOfSlide } from '../../core/model/queries';
import type { Slide } from '../../core/model/types';
import { AiService } from '../../services/ai';
import { useEditorStore } from '../state/EditorContext';
import { dialogs } from '../state/dialogs';
import { Icon } from '../ui/Icon';
import { useAiSettings, useAiTask } from './useAi';

/**
 * 备注栏里的"AI 写讲稿"：按这一页和前后页的内容写一段口语讲稿。
 * 先显示在备注栏上方，点"用这段"才写进备注（已经有备注时替换，可撤销）。
 */
export function AiNotes({ slide }: { slide: Slide }) {
  const store = useEditorStore();
  const { ready } = useAiSettings();
  const task = useAiTask();
  const [draft, setDraft] = useState<string | null>(null);

  const write = async () => {
    setDraft('');
    const { doc } = store.getState();
    const out = await task.run((signal) => AiService.writeNotes(doc, indexOfSlide(doc, slide.id), { signal, onText: setDraft }));
    if (out !== undefined) setDraft(out);
  };
  const discard = () => { task.cancel(); setDraft(null); };
  const accept = () => {
    if (!draft) return;
    store.dispatch(setSlideNotes(slide.id, draft));
    store.sealHistory();
    setDraft(null);
  };

  return (
    <>
      <button type="button" className="btn small ghost notes-ai" disabled={task.running}
        title={ready ? '按这一页的内容写一段讲稿' : '先设置 AI'}
        onClick={() => (ready ? write() : dialogs.open('ai-settings'))}>
        <Icon name="sparkles" size={13} />{task.running ? '正在写…' : 'AI 写讲稿'}
      </button>
      {draft !== null && (
        <div className="notes-draft" role="region" aria-label="AI 写的讲稿">
          <div className={'ai-result' + (task.running ? ' streaming' : '')}>{draft || '正在写…'}</div>
          {task.error && <p className="ai-error" role="alert">{task.error}</p>}
          <div className="ai-rewrite-actions">
            <button type="button" className="btn small ghost" onClick={discard}>{task.running ? '取消' : '不用'}</button>
            <button type="button" className="btn small ghost" disabled={task.running} onClick={write}>重写</button>
            <span className="spacer" />
            <button type="button" className="btn small primary" disabled={task.running || !draft} onClick={accept}>
              {slide.notes?.trim() ? '替换现有备注' : '用这段'}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
