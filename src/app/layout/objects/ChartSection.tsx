import { useEffect } from 'react';
import type { ChartObject, ChartOptions, ChartType, Slide } from '../../../core/model/types';
import { updateObject, type ObjectPatch } from '../../../core/commands';
import {
  CHART_TEXT_MAX, CHART_TEXT_MIN, CHART_TEXT_SIZE, CHART_TITLE_MAX, CHART_TYPES, CHART_UNIT_MAX, canStack, isCartesian, resolveChartOptions,
  type ChartFlag,
} from '../../../core/objects';
import { pxToUnits, unitsToPx } from '../../../core/layout';
import { useEditorStore } from '../../state/EditorContext';
import { chartEditing, useChartEditing } from '../../state/chartEditing';
import { ChartPreview } from '../../insert/previews';
import { ColorPicker } from '../../ui/ColorPicker';
import { NumberInput } from '../../ui/NumberInput';
import { PanelSection } from '../../ui/PanelSection';
import { Icon } from '../../ui/Icon';
import { ChartDataDialog } from './ChartDataDialog';

/** 各开关在哪些图上有意义 */
const FLAGS: readonly { id: ChartFlag; label: string; when?: (t: ChartType) => boolean }[] = [
  { id: 'legend', label: '图例' },
  { id: 'labels', label: '数据标签' },
  { id: 'grid', label: '网格线', when: isCartesian },
  { id: 'stacked', label: '堆叠', when: canStack },
  { id: 'smooth', label: '平滑曲线', when: (t) => t === 'line' || t === 'area' },
  { id: 'grow', label: '入场时数据长出来' },
];

/**
 * 图表：种类、标题、单位、开关（图例、数据标签、网格、堆叠、平滑、生长动画）、文字大小、各系列颜色，
 * 和"编辑数据"（像 Excel 一样的小表格，见 ChartDataDialog）。
 */
export function ChartSection({ slide, chart }: { slide: Slide; chart: ChartObject }) {
  const store = useEditorStore();
  const editingData = useChartEditing() === chart.id;
  const opts = resolveChartOptions(chart);
  const apply = (patch: ObjectPatch, label: string, mergeKey?: string) => store.dispatch(updateObject(slide.id, chart.id, patch, label, mergeKey));
  const setOption = (patch: Partial<ChartOptions>, label: string, mergeKey?: string) => apply({ options: patch }, label, mergeKey);
  const pie = !isCartesian(chart.chart);
  // 换了选中的东西（这一节不显示了），数据表格也关掉
  useEffect(() => () => chartEditing.close(), [chart.id]);

  return (
    <PanelSection title="图表">
      <div className="chip-grid three" role="radiogroup" aria-label="图表种类">
        {CHART_TYPES.map((t) => {
          const on = chart.chart === t.id;
          return (
            <button key={t.id} type="button" role="radio" aria-checked={on} className={'chip chart-chip' + (on ? ' on' : '')}
              onClick={() => apply({ chart: t.id }, '换图表种类')}>
              <ChartPreview chart={t.id} size={18} />
              {t.label}
            </button>
          );
        })}
      </div>

      <button type="button" className="btn small block" onClick={() => chartEditing.open(chart.id)}>
        <Icon name="table" size={14} />编辑数据
      </button>

      <div className="row">
        <label className="field" htmlFor="chart-title">
          <span>标题</span>
          <input id="chart-title" type="text" maxLength={CHART_TITLE_MAX} placeholder="（不显示）" value={chart.options?.title ?? ''}
            onChange={(e) => setOption({ title: e.target.value || undefined }, '图表标题', 'chart-title')} onBlur={store.sealHistory} />
        </label>
        <label className="field compact" htmlFor="chart-unit">
          <span>单位</span>
          <input id="chart-unit" type="text" maxLength={CHART_UNIT_MAX} placeholder="如 %、万" value={chart.options?.unit ?? ''}
            onChange={(e) => setOption({ unit: e.target.value || undefined }, '数值单位', 'chart-unit')} onBlur={store.sealHistory} />
        </label>
      </div>

      <div className="check-grid">
        {FLAGS.filter((f) => !f.when || f.when(chart.chart)).map((f) => (
          <label key={f.id} className="check">
            <input type="checkbox" checked={opts[f.id]} onChange={(e) => setOption({ [f.id]: e.target.checked }, f.label)} />
            {f.label}
          </label>
        ))}
      </div>

      <label className="field inline" htmlFor="chart-text">
        <span className="label" title="图表里坐标轴、图例、标签的字号（像素，按 1080p 成片计）">字号</span>
        <NumberInput id="chart-text" step={1} digits={0} value={unitsToPx(chart.textSize ?? CHART_TEXT_SIZE)}
          onChange={(px) => apply({ textSize: Math.min(CHART_TEXT_MAX, Math.max(CHART_TEXT_MIN, pxToUnits(px))) }, '图表文字大小', 'chart-text')}
          onCommit={store.sealHistory} />
      </label>

      {!pie && (
        <div className="series-colors">
          {chart.data.series.map((s, i) => (
            <div key={i} className="field inline color-field">
              <span className="label">{s.name || `系列 ${i + 1}`}</span>
              <ColorPicker label={`${s.name || `系列 ${i + 1}`}的颜色`} slide={slide} value={s.color ?? (i === 0 ? 'accent' : 'none')} allowNone
                onChange={(c, live) => apply({
                  data: { ...chart.data, series: chart.data.series.map((x, j) => (j === i ? { ...x, color: c === 'none' ? undefined : c } : x)) },
                }, '系列颜色', live ? `series-color-${i}` : undefined)}
                onCommit={store.sealHistory} />
            </div>
          ))}
          <p className="hint">颜色选"无"表示按调色板自动配色（第一个系列是主题色）。</p>
        </div>
      )}

      {editingData && <ChartDataDialog slide={slide} chart={chart} onClose={() => chartEditing.close()} />}
    </PanelSection>
  );
}
