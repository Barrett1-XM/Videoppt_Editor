import { useState } from 'react';
import { REWRITE_ACTIONS, type RewriteAction } from '../../core/ai';
import { EffectCatalog } from '../../core/effects/catalog';
import { AiService } from '../../services/ai';
import { useEditor, useSelectedSlide } from '../state/EditorContext';
import { dialogs } from '../state/dialogs';
import { Popover } from '../ui/Popover';
import { Icon } from '../ui/Icon';
import { useAiSettings, useAiTask } from './useAi';

/**
 * 文字旁边的"AI 改写"小按钮：选一种改法（精简、更有力……），先看结果，满意再替换（可撤销）。
 * where 告诉 AI 这段字在哪（"要点 2 · 描述"），改出来的长短更合适。
 */
export function AiRewrite({ value, where, onApply }: { value: string; where: string; onApply: (text: string) => void }) {
  const { ready } = useAiSettings();
  const task = useAiTask();
  const deckTitle = useEditor((s) => s.doc.title);
  const slide = useSelectedSlide();
  const [open, setOpen] = useState(false);
  const [action, setAction] = useState<RewriteAction | null>(null);
  const [result, setResult] = useState('');

  const page = EffectCatalog.get(slide?.effect)?.name;
  const start = async (a: RewriteAction) => {
    setAction(a);
    setResult('');
    const out = await task.run((signal) => AiService.rewrite(value, a, { deckTitle, where: [page, where].filter(Boolean).join(' · ') }, { signal, onText: setResult }));
    if (out !== undefined) setResult(out);
  };
  const close = () => { task.cancel(); setOpen(false); setAction(null); setResult(''); };
  const apply = () => { onApply(result); close(); };

  if (!value.trim()) return null;
  return (
    <Popover label="AI 改写" triggerClass="ai-trigger" open={open} onOpenChange={(v) => (v ? setOpen(true) : close())}
      trigger={<Icon name="sparkles" size={13} />}>
      <div className="ai-rewrite">
        {!ready ? (
          <p className="hint">先设置 AI 才能改写。<button type="button" className="link" onClick={() => { close(); dialogs.open('ai-settings'); }}>去设置</button></p>
        ) : !action ? (
          <div className="menu" role="menu">
            {REWRITE_ACTIONS.map((a) => (
              <button key={a.id} type="button" role="menuitem" onClick={() => start(a.id)}>{a.label}</button>
            ))}
          </div>
        ) : (
          <>
            <p className="popover-title">{REWRITE_ACTIONS.find((a) => a.id === action)?.label}</p>
            <div className={'ai-result' + (task.running ? ' streaming' : '')}>{result || (task.running ? '正在改写…' : '')}</div>
            {task.error && <p className="ai-error" role="alert">{task.error}</p>}
            <div className="ai-rewrite-actions">
              <button type="button" className="btn small ghost" onClick={() => { task.cancel(); setAction(null); setResult(''); }}>换一种</button>
              <button type="button" className="btn small ghost" disabled={task.running} onClick={() => start(action)}>重试</button>
              <span className="spacer" />
              <button type="button" className="btn small primary" disabled={task.running || !result.trim()} onClick={apply}>替换</button>
            </div>
          </>
        )}
      </div>
    </Popover>
  );
}
