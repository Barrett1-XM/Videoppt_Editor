import { useState } from 'react';
import { BRIEF_MAX, DECK_PAGES_DEFAULT, DECK_PAGES_MAX, DECK_PAGES_MIN, type DeckBrief } from '../../core/ai';
import { replaceDocument } from '../../core/commands';
import { TEMPLATE_CATEGORIES, type TemplateCategory } from '../../core/templates';
import { AiService } from '../../services/ai';
import { useEditorStore } from '../state/EditorContext';
import { dialogs } from '../state/dialogs';
import { Modal } from '../ui/Modal';
import { Icon } from '../ui/Icon';
import { useAiSettings, useAiTask } from './useAi';

/** 点一下就能用的示例，让用户知道"一句话"可以写到多具体 */
const EXAMPLES = [
  '给投资人讲我们的校园二手书小程序，天使轮融资，想突出增长和团队',
  '智能手表新品发布会，主打 14 天续航和血压监测，面向年轻上班族',
  '大学生创新创业大赛答辩：用 AI 帮农户识别病虫害',
  '部门年终汇报：销售额增长 32%，明年重点开拓华东市场',
];

/**
 * 一句话生成整套演示：写主题，选场景、页数，AI 挑模板、排页面、写文字和讲稿。
 * 生成的演示替换当前演示（可以撤销）；生成过程中显示写到第几页，随时可以取消。
 */
export function AiDeckDialog({ accent, onClose }: { accent: string; onClose: () => void }) {
  const store = useEditorStore();
  const { ready } = useAiSettings();
  const task = useAiTask();
  const [topic, setTopic] = useState('');
  const [pages, setPages] = useState(DECK_PAGES_DEFAULT);
  const [category, setCategory] = useState<TemplateCategory | undefined>();
  const [notes, setNotes] = useState(true);
  const [progress, setProgress] = useState(0);

  const generate = async () => {
    setProgress(0);
    const brief: DeckBrief = { topic, pages, category, notes };
    const doc = await task.run((signal) => AiService.generateDeck(brief, accent, { signal, onProgress: setProgress }));
    if (!doc) return;
    store.dispatch(replaceDocument(doc, 'AI 生成演示'));
    onClose();
  };

  return (
    <Modal title="AI 生成演示" onClose={onClose}>
      <p className="hint lead">说说要讲什么、讲给谁听。AI 会挑一套模板，排好页面，写好每一页的文字{notes ? '和讲稿' : ''}，之后每个字都可以改。</p>

      <label className="field" htmlFor="ai-topic">
        <span>主题</span>
        <textarea id="ai-topic" rows={3} maxLength={BRIEF_MAX} value={topic} disabled={task.running}
          placeholder="例如：给投资人讲我们的校园二手书小程序，天使轮融资" onChange={(e) => setTopic(e.target.value)} />
      </label>
      <div className="ai-examples">
        {EXAMPLES.map((e) => (
          <button key={e} type="button" className="chip small" disabled={task.running} onClick={() => setTopic(e)}>{e}</button>
        ))}
      </div>

      <div className="field">
        <span>场景</span>
        <div className="chip-grid" role="radiogroup" aria-label="场景">
          <button type="button" role="radio" aria-checked={!category} className={'chip' + (!category ? ' on' : '')}
            disabled={task.running} onClick={() => setCategory(undefined)}>AI 判断</button>
          {TEMPLATE_CATEGORIES.map((c) => (
            <button key={c.id} type="button" role="radio" aria-checked={category === c.id} className={'chip' + (category === c.id ? ' on' : '')}
              disabled={task.running} onClick={() => setCategory(c.id)}>{c.label}</button>
          ))}
        </div>
      </div>

      <div className="ai-row">
        <label className="field" htmlFor="ai-pages">
          <span>页数</span>
          <input id="ai-pages" type="number" min={DECK_PAGES_MIN} max={DECK_PAGES_MAX} value={pages} disabled={task.running}
            onChange={(e) => setPages(Number(e.target.value))} />
        </label>
        <label className="check">
          <input type="checkbox" checked={notes} disabled={task.running} onChange={(e) => setNotes(e.target.checked)} />
          每页写好讲稿
        </label>
      </div>

      {!ready && (
        <p className="ai-setup">
          <Icon name="sparkles" size={14} />还没有设置 AI。
          <button type="button" className="link" onClick={() => dialogs.open('ai-settings')}>去设置</button>
          （DeepSeek、通义千问、Kimi、智谱都可以）
        </p>
      )}
      {task.running && (
        <p className="ai-progress" role="status">
          <span className="spinner" aria-hidden="true" />
          {progress > 0 ? `正在写第 ${progress} 页…` : '正在构思整体结构…'}
        </p>
      )}
      {task.error && <p className="ai-error" role="alert">{task.error}</p>}

      <div className="modal-foot">
        <button type="button" className="link" onClick={() => dialogs.open('outline')}>不用 AI，按大纲生成</button>
        <span className="spacer" />
        {task.running
          ? <button className="btn ghost" onClick={task.cancel}>取消</button>
          : <button className="btn ghost" onClick={onClose}>关闭</button>}
        <button className="btn primary" disabled={!ready || !topic.trim() || task.running} onClick={generate}>
          <Icon name="sparkles" size={14} />生成（替换当前演示，可撤销）
        </button>
      </div>
    </Modal>
  );
}
