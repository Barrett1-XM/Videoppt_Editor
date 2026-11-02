import { describe, expect, it } from 'vitest';
import type { ChartObject } from '../src/core/model/types';
import { patchObject } from '../src/core/commands';
import {
  CHART_MAX_CATEGORIES, CHART_MAX_SERIES, CHART_PALETTE, CHART_TYPES, barShapes, chartFromGrid, chartToGrid, createChart, decimalsOf,
  formatChartValue, lineSeries, niceScale, normalizeObject, objectLabel, paletteColor, parseChartNumber, pieSlices, scaleObject, smoothControls,
  valueExtent, valuePosition, type PlotRect,
} from '../src/core/objects';

const plot: PlotRect = { x: 0, y: 0, w: 400, h: 200 };

function chart(type: ChartObject['chart'], series: (number | null)[][], options?: ChartObject['options']): ChartObject {
  return {
    ...createChart(type),
    data: { categories: series[0].map((_, i) => `C${i}`), series: series.map((values, i) => ({ name: `S${i}`, values })) },
    options,
  };
}

describe('图表：数据规则', () => {
  it('每种新建的图表都合法，规范化不改变它', () => {
    for (const t of CHART_TYPES) {
      const c = createChart(t.id);
      expect(normalizeObject(c)).toEqual(c);
    }
    expect(objectLabel(createChart('pie'))).toBe('饼图');
    expect(objectLabel({ ...createChart('line'), options: { title: '用户增长' } })).toBe('折线图：用户增长');
  });

  it('规范化：值和分类一样多，非数字变成空值，系列和分类有上限，没有数据整个丢掉', () => {
    const raw = {
      ...createChart('column'),
      data: { categories: ['a', 'b', 'c'], series: [{ name: ' 收入 ', values: [1, 'x', Infinity, 9] }] },
    };
    const c = normalizeObject(raw) as ChartObject;
    expect(c.data.series[0]).toEqual({ name: '收入', values: [1, null, null] });
    const big = normalizeObject({
      ...raw,
      data: { categories: Array(40).fill('x'), series: Array(12).fill({ name: 's', values: [] }) },
    }) as ChartObject;
    expect(big.data.categories).toHaveLength(CHART_MAX_CATEGORIES);
    expect(big.data.series).toHaveLength(CHART_MAX_SERIES);
    expect(normalizeObject({ ...raw, data: { categories: [], series: [] } })).toBeUndefined();
    expect(normalizeObject({ ...raw, chart: 'radar' })).toBeUndefined();
  });

  it('选项只存和缺省不同的；饼图的数据标签缺省就开着', () => {
    const c = normalizeObject({ ...createChart('pie'), options: { labels: true, legend: true, stacked: false, unit: '%' } }) as ChartObject;
    expect(c.options).toEqual({ unit: '%' });
    const col = patchObject(createChart('column'), { options: { labels: true } }) as ChartObject;
    expect(col.options).toEqual({ labels: true });
    expect((patchObject(col, { options: { labels: undefined } }) as ChartObject).options).toBeUndefined();
  });

  it('整体缩放：大小和文字一起变', () => {
    const c = scaleObject(createChart('column'), 0.5, [0, 0]) as ChartObject;
    expect(c.w).toBeCloseTo(3.5, 3);
    expect(c.textSize).toBeCloseTo(0.08, 3);
  });
});

describe('图表：数据表格', () => {
  it('数据和表格互相转换（Excel 的样子）', () => {
    const data = createChart('column').data;
    const grid = chartToGrid(data);
    expect(grid[0]).toEqual(['', '营业收入', '毛利']);
    expect(grid[1]).toEqual(['2023', '120', '46']);
    expect(chartFromGrid(grid)).toEqual(data);
  });

  it('认得千分位、货币、百分号；不是数的格子当作空值；系列颜色按位置保留', () => {
    expect(parseChartNumber('1,200')).toBe(1200);
    expect(parseChartNumber('¥ 3.5')).toBe(3.5);
    expect(parseChartNumber('47%')).toBe(47);
    expect(parseChartNumber('-0.5')).toBe(-0.5);
    expect(parseChartNumber('约 30')).toBeNull();
    expect(parseChartNumber('')).toBeNull();
    const prev = { categories: ['a'], series: [{ name: 'x', values: [1], color: '#ff0000' }] };
    const d = chartFromGrid([['', '新名字'], ['一月', 'abc'], ['', '']], prev)!;
    expect(d).toEqual({ categories: ['一月'], series: [{ name: '新名字', values: [null], color: '#ff0000' }] });
    expect(chartFromGrid([['', 'x']])).toBeUndefined();
  });
});

describe('图表：刻度和数值', () => {
  it('刻度好读，包含 0，覆盖数据', () => {
    expect(niceScale(0, 980)).toEqual({ min: 0, max: 1000, ticks: [0, 200, 400, 600, 800, 1000] });
    expect(niceScale(-30, 210).ticks).toContain(0);
    const s = niceScale(0.12, 0.47);
    expect(s.min).toBe(0);
    expect(s.max).toBeGreaterThanOrEqual(0.47);
    expect(niceScale(5, 5).max).toBeGreaterThanOrEqual(5);
    expect(niceScale(0, 0)).toEqual({ min: 0, max: 1, ticks: [0, 0.2, 0.4, 0.6, 0.8, 1] });
  });

  it('堆叠时数值轴按每个分类的总和', () => {
    const c = chart('column', [[10, 20], [5, -8]], { stacked: true });
    expect(valueExtent(c)).toEqual([-8, 20]);
    expect(valueExtent({ ...c, options: undefined })).toEqual([-8, 20]);
    expect(valueExtent(chart('column', [[10, 20], [30, 5]], { stacked: true }))).toEqual([0, 40]);
  });

  it('数值显示：千分位、小数位、单位', () => {
    expect(formatChartValue(1234567, 0, '万')).toBe('1,234,567万');
    expect(formatChartValue(0.5, 2, '%')).toBe('0.50%');
    expect(decimalsOf({ categories: ['a', 'b'], series: [{ name: '', values: [1.25, 3] }] })).toBe(2);
    expect(decimalsOf({ categories: ['a'], series: [{ name: '', values: [1.23456] }] })).toBe(2);
  });
});

describe('图表：几何', () => {
  it('柱状图：分组的柱子并排，高度对应数值，长出来时从 0 往上长', () => {
    const c = chart('column', [[100, 50], [80, 20]]);
    const scale = niceScale(0, 100);
    const bars = barShapes(c, plot, scale);
    expect(bars).toHaveLength(4);
    const [a, b] = bars;
    expect(a.h).toBeCloseTo(200, 6);
    expect(b.h).toBeCloseTo(160, 6);
    expect(b.x).toBeGreaterThan(a.x + a.w);
    const half = barShapes(c, plot, scale, 0.5);
    expect(half[0].h).toBeCloseTo(100, 6);
    expect(half[0].y + half[0].h).toBeCloseTo(200, 6); // 底边还在 0 的位置
  });

  it('负值的柱子往下长；堆叠的柱子接着摞', () => {
    const neg = barShapes(chart('column', [[-20, 40]]), plot, niceScale(-20, 40));
    expect(neg[0].dir).toBe('down');
    expect(neg[0].y).toBeCloseTo(valuePosition({ chart: 'column' }, plot, niceScale(-20, 40), 0), 6);
    const stacked = barShapes(chart('column', [[10], [30]], { stacked: true }), plot, niceScale(0, 40));
    expect(stacked[1].y + stacked[1].h).toBeCloseTo(stacked[0].y, 6);
  });

  it('条形图横着画，分类从上往下', () => {
    const bars = barShapes(chart('bar', [[10, 30]]), plot, niceScale(0, 30));
    expect(bars[0].dir).toBe('right');
    expect(bars[1].w).toBeCloseTo(400, 6);
    expect(bars[1].y).toBeGreaterThan(bars[0].y);
  });

  it('折线图：空值处断开；堆叠的面积图一层压一层', () => {
    const lines = lineSeries(chart('line', [[1, null, 3]]), plot, niceScale(0, 3));
    expect(lines[0].points[1]).toBeNull();
    const area = lineSeries(chart('area', [[1, 1], [2, 2]], { stacked: true }), plot, niceScale(0, 3));
    expect(area[1].base[0]).toBeCloseTo(area[0].points[0]!.y, 6);
    expect(area[1].points[0]!.y).toBeCloseTo(valuePosition({ chart: 'area' }, plot, niceScale(0, 3), 3), 6);
  });

  it('平滑曲线经过每个点，不冲过单调的数据', () => {
    const pts = [{ x: 0, y: 0 }, { x: 1, y: 10 }, { x: 2, y: 10 }, { x: 3, y: 20 }];
    const ctl = smoothControls(pts);
    expect(ctl).toHaveLength(3);
    // 中间那段数据持平：控制点不高于 10、不低于 10
    expect(ctl[1].c1[1]).toBeCloseTo(10, 6);
    expect(ctl[1].c2[1]).toBeCloseTo(10, 6);
  });

  it('饼图：比例加起来是 1，从正上方顺时针，转出来时整体按进度展开；负数和空值不算', () => {
    const slices = pieSlices(chart('pie', [[30, null, -5, 70]]));
    expect(slices.map((s) => s.category)).toEqual([0, 3]);
    expect(slices[0].fraction + slices[1].fraction).toBeCloseTo(1, 9);
    expect(slices[0].start).toBeCloseTo(-Math.PI / 2, 9);
    expect(slices[1].end).toBeCloseTo(Math.PI * 1.5, 9);
    const half = pieSlices(chart('pie', [[30, 70]]), 0.5);
    expect(half[1].end).toBeCloseTo(Math.PI / 2, 9);
    expect(pieSlices(chart('pie', [[0, null]]))).toEqual([]);
  });
});

describe('图表：配色', () => {
  it('第一个系列是主题色，之后的颜色跳过和主题色太像的', () => {
    expect(paletteColor(0, '#1677ff')).toBe('#1677ff');
    // 主题色是蓝色时，调色板里的蓝色（#3b9ae8）不会出现
    const colors = Array.from({ length: 8 }, (_, i) => paletteColor(i + 1, '#1677ff'));
    expect(colors).not.toContain('#3b9ae8');
    expect(colors.every((c) => CHART_PALETTE.includes(c))).toBe(true);
  });
});
