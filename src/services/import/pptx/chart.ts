import type { ChartData, ChartObject, ChartOptions, ChartSeries, ChartType } from '../../../core/model/types';
import { fillColor } from './colors';
import type { ObjectStart, SlideScope } from './context';
import { plainOf } from './text';
import { child, kids, num, path, type XNode } from './xml';

/**
 * 图表部件（c:chartSpace）→ 图表元素。数据取图表里缓存的值（PowerPoint 每次保存都会写），
 * 不用打开内嵌的 Excel。柱状、条形、折线、面积、饼图、环形图（含三维的写法）对上我们的图表；
 * 散点图按折线近似；雷达图、气泡图这类没有对应的跳过。
 */

const KINDS: Record<string, (plot: XNode) => ChartType> = {
  'c:barChart': (n) => (child(n, 'c:barDir')?.attrs.val === 'bar' ? 'bar' : 'column'),
  'c:bar3DChart': (n) => (child(n, 'c:barDir')?.attrs.val === 'bar' ? 'bar' : 'column'),
  'c:lineChart': () => 'line',
  'c:line3DChart': () => 'line',
  'c:scatterChart': () => 'line',
  'c:areaChart': () => 'area',
  'c:area3DChart': () => 'area',
  'c:pieChart': () => 'pie',
  'c:pie3DChart': () => 'pie',
  'c:ofPieChart': () => 'pie',
  'c:doughnutChart': () => 'donut',
};

/** 缓存里的一列值（按 idx 放，缺的是空） */
function cache(ref: XNode | undefined): (string | undefined)[] {
  const c = ref && (child(ref, 'c:strRef') ?? child(ref, 'c:numRef') ?? child(ref, 'c:multiLvlStrRef'));
  const data = c ? child(c, 'c:strCache') ?? child(c, 'c:numCache') ?? child(c, 'c:multiLvlStrCache') : child(ref, 'c:strLit') ?? child(ref, 'c:numLit');
  // 多级分类只取最里面一级
  const level = data?.name === 'c:multiLvlStrCache' ? child(data, 'c:lvl') : data;
  const count = num(child(data, 'c:ptCount'), 'val', 0)!;
  const out: (string | undefined)[] = Array(count).fill(undefined);
  for (const pt of kids(level, 'c:pt')) {
    const i = num(pt, 'idx', -1)!;
    if (i >= 0 && i < 1000) out[i] = child(pt, 'c:v')?.text;
  }
  return out;
}

function seriesName(ser: XNode, i: number): string {
  const tx = child(ser, 'c:tx');
  return cache(tx)[0] ?? child(tx, 'c:v')?.text ?? `系列 ${i + 1}`;
}

export function readChart(partPath: string | undefined, base: ObjectStart, h: number, scope: SlideScope): ChartObject | undefined {
  const space = partPath ? scope.pkg.xml(partPath) : undefined;
  const chart = child(space, 'c:chart');
  const plot = child(chart, 'c:plotArea');
  const group = plot?.children.find((c) => KINDS[c.name]);
  if (!group) {
    scope.report.skip('这种图表（雷达图、气泡图、股价图……）');
    return undefined;
  }
  const type = KINDS[group.name](group);
  if (group.name === 'c:scatterChart') scope.report.approximate('散点图（换成了折线图）');

  const sers = kids(group, 'c:ser');
  const catTag = group.name === 'c:scatterChart' ? 'c:xVal' : 'c:cat';
  const valTag = group.name === 'c:scatterChart' ? 'c:yVal' : 'c:val';
  const cats = sers.length ? cache(child(sers[0], catTag)) : [];
  const series: ChartSeries[] = sers.map((ser, i) => {
    const values = cache(child(ser, valTag)).map((v) => (v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v)));
    const s: ChartSeries = { name: seriesName(ser, i), values };
    const fill = path(ser, 'c:spPr/a:solidFill') ?? path(ser, 'c:spPr/a:ln/a:solidFill');
    const color = fill ? fillColor(fill, scope.master.theme) : undefined;
    if (color && type !== 'pie' && type !== 'donut') s.color = color.hex;
    return s;
  });
  const length = Math.max(cats.length, ...series.map((s) => s.values.length));
  if (!series.length || !length) {
    scope.report.skip('没有数据的图表');
    return undefined;
  }
  const data: ChartData = {
    categories: Array.from({ length }, (_, i) => cats[i] ?? `${i + 1}`),
    series: series.map((s) => ({ ...s, values: Array.from({ length }, (_, i) => s.values[i] ?? null) })),
  };

  const options: ChartOptions = {};
  const title = child(chart, 'c:title');
  const deleted = child(chart, 'c:autoTitleDeleted')?.attrs.val === '1';
  const titleText = plainOf(path(title, 'c:tx/c:rich')).replace(/\n/g, ' ') || cache(path(title, 'c:tx'))[0];
  if (titleText) options.title = titleText;
  else if (title && !deleted && series.length === 1) options.title = series[0].name;
  options.legend = !!child(chart, 'c:legend');
  const showVal = (n: XNode | undefined) => path(n, 'c:dLbls/c:showVal')?.attrs.val === '1' || (type === 'pie' || type === 'donut' ? path(n, 'c:dLbls/c:showPercent')?.attrs.val === '1' : false);
  if (showVal(group) || sers.some(showVal)) options.labels = true;
  else if (type === 'pie' || type === 'donut') options.labels = false;
  const grouping = child(group, 'c:grouping')?.attrs.val;
  if (grouping === 'stacked' || grouping === 'percentStacked') options.stacked = true;
  if (type === 'line' && sers.some((s) => child(s, 'c:smooth')?.attrs.val === '1')) options.smooth = true;
  const format = path(sers[0], `${valTag}/c:numRef/c:numCache/c:formatCode`)?.text ?? '';
  if (format.includes('%')) options.unit = '%';

  scope.report.charts++;
  return { ...base, kind: 'chart', h, chart: type, data, options };
}
