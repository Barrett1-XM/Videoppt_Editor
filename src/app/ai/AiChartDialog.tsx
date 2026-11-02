import { useMemo, useState } from 'react';
import { CHART_TEXT_MAX, chartFromText, type ChartDraft } from '../../core/ai';
import type { ChartObject, ChartType } from '../../core/model/types';
import { CHART_TYPES, createChart, isCartesian, normalizeChartOptions } from '../../core/objects';
import { AiService } from '../../services/ai';
import { insertAtCenter } from '../actions/objects';
import { useEditorStore } from '../state/EditorContext';
import { dialogs } from '../state/dialogs';
import { ChartPreview } from '../insert/previews';
import { Modal } from '../ui/Modal';
import { Icon } from '../ui/Icon';
import { useAiSettings, useAiTask } from './useAi';

const EXAMPLE = '2022 年营收 120 万元，2023 年 260 万元，2024 年 540 万元，2025 年预计达到 980 万元。';

/**
 * 数字变图表：粘贴一段带数字的文字（或 Excel 里复制的表格），马上按规则认出数据、推荐图表；
 * 规则认不出来时请 AI 整理。确认后插入到当前页，之后和普通图表一样可以改数据、换类型。
 */
export function AiChartDialog({ onClose }: { onClose: () => void }) {
  const store = useEditorStore();
  const { ready } = useAiSettings();
  const task = useAiTask();
  const [text, setText] = useState('');
  const [fromAi, setFromAi] = useState<ChartDraft | null>(null);
  const [type, setType] = useState<ChartType | null>(null);

  const local = useMemo(() => chartFromText(text), [text]);
  const draft = fromAi ?? local;
  const chart = type ?? draft?.chart ?? 'column';

  const edit = (t: string) => { setText(t); setFromAi(null); setType(null); };
  const askAi = async () => {
    const out = await task.run((signal) => AiService.chartFromText(text, { signal }));
    if (out) { setFromAi(out); setType(null); }
  };
  const insert = () => {
    if (!draft) return;
    const base = createChart(chart);
    const options = normalizeChartOptions({ ...base.options, title: draft.title || undefined, unit: draft.unit || (isCartesian(chart) ? undefined : base.options?.unit) }, chart);
    const o: ChartObject = { ...base, data: draft.data, ...(options ? { options } : {}) };
    if (!options) delete o.options;
    insertAtCenter(store, [o], '插入图表');
    onClose();
  };

  return (
    <Modal title="数字变图表" onClose={onClose}>
      <p className="hint lead">粘贴一段带数字的文字，或者从 Excel 复制一块表格。能直接认出来的马上出图；认不出来时可以请 AI 整理。</p>
      <textarea id="ai-chart-text" className="outline" rows={5} maxLength={CHART_TEXT_MAX} value={text}
        placeholder={EXAMPLE} onChange={(e) => edit(e.target.value)} />
      {!text && <button type="button" className="link small" onClick={() => edit(EXAMPLE)}>用示例试试</button>}

      {draft ? (
        <div className="ai-chart-found">
          <p className="popover-title">{fromAi ? 'AI 整理出的数据' : '认出的数据'}{draft.title ? `：${draft.title}` : ''}</p>
          <div className="data-grid-wrap">
            <table className="data-grid">
              <thead><tr><th />{draft.data.series.map((s, i) => <th key={i}>{s.name}</th>)}</tr></thead>
              <tbody>
                {draft.data.categories.map((c, r) => (
                  <tr key={r}><th>{c}</th>{draft.data.series.map((s, i) => <td key={i}>{s.values[r] ?? ''}{draft.unit && s.values[r] !== null ? ` ${draft.unit}` : ''}</td>)}</tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="insert-charts" role="radiogroup" aria-label="图表类型">
            {CHART_TYPES.map((t) => (
              <button key={t.id} type="button" role="radio" aria-checked={chart === t.id} className={'insert-cell chart' + (chart === t.id ? ' on' : '')}
                onClick={() => setType(t.id)}>
                <ChartPreview chart={t.id} />
                <span>{t.label}{t.id === draft.chart ? '（推荐）' : ''}</span>
              </button>
            ))}
          </div>
        </div>
      ) : text.trim() ? (
        <p className="hint">没有直接认出数据{ready ? '，可以请 AI 整理。' : '。设置 AI 后可以请 AI 整理。'}</p>
      ) : null}

      {task.error && <p className="ai-error" role="alert">{task.error}</p>}

      <div className="modal-foot">
        {ready ? (
          <button className="btn ghost" disabled={!text.trim() || task.running} onClick={askAi}>
            <Icon name="sparkles" size={14} />{task.running ? '正在整理…' : draft ? '不对？请 AI 重新整理' : '请 AI 整理'}
          </button>
        ) : (
          <button type="button" className="link" onClick={() => dialogs.open('ai-settings')}>设置 AI</button>
        )}
        <span className="spacer" />
        <button className="btn ghost" onClick={onClose}>取消</button>
        <button className="btn primary" disabled={!draft || task.running} onClick={insert}>插入图表</button>
      </div>
    </Modal>
  );
}
