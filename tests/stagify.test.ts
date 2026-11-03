import { describe, expect, it } from 'vitest';
import type { ChartObject, ImageObject, Slide, SlideObject, TextObject } from '../src/core/model/types';
import { createPresentation, createSlide } from '../src/core/model/factory';
import { createLine, createShape, createText } from '../src/core/objects';
import { richFromPlain } from '../src/core/richtext/rich';
import { analyzeSlide, canStagify, parseMilestone, parseStat, planStagify, stagifySlide, suggestSmartPage, toBullets } from '../src/core/stagify';
import { stagifySlides } from '../src/core/commands';

/** v1.14：发布会化——读懂普通页面，换成智能页面 */

function text(t: string, size: number, y: number, extra: Partial<TextObject> = {}): TextObject {
  return { ...createText('body', t), text: richFromPlain(t), style: { size }, y, ...extra };
}
function page(objects: SlideObject[], extra: Partial<Slide> = {}): Slide {
  return { ...createSlide('blank'), objects, ...extra };
}
const at = (index: number, count = 10) => ({ index, count });
const image = (w: number, h: number, x = 0): ImageObject => ({ id: `img${w}`, kind: 'image', src: 'data:image/png;base64,AA', x, y: 0, w, h });

describe('读懂一页', () => {
  it('最大的字是标题；其余按从上到下排成条目；母版装饰、隐藏的、页码不算', () => {
    const c = analyzeSlide(page([
      text('第二段', 0.2, -1),
      text('标题', 0.5, 2.5),
      text('第一段\n第一段续', 0.2, 0),
      text('7', 0.12, -3),
      text('公司 Logo', 0.6, 2.8, { locked: true }),
      text('藏起来', 0.6, 2, { hidden: true }),
    ]));
    expect(c.title).toBe('标题');
    expect(c.items.map((i) => i.text)).toEqual(['第一段', '第一段续', '第二段']);
  });

  it('只有空白页上摆着元素的页可以发布会化', () => {
    expect(canStagify(page([text('a', 0.3, 0)]))).toBe(true);
    expect(canStagify(page([]))).toBe(false);
    expect(canStagify(page([text('a', 0.3, 0, { locked: true })]))).toBe(false);
    expect(canStagify(createSlide('title'))).toBe(false);
  });

  it('数字、年份、"标题：说明"的拆法', () => {
    expect(parseStat('销量 120 万台')).toEqual({ prefix: '', value: 120, decimals: 0, unit: '万台', label: '销量' });
    expect(parseStat('好评率 98.5%')).toEqual({ prefix: '', value: 98.5, decimals: 1, unit: '%', label: '好评率' });
    expect(parseStat('¥ 1,299 起售')).toMatchObject({ prefix: '¥', value: 1299, label: '起售' });
    expect(parseStat('没有数字')).toBeNull();
    expect(parseMilestone('2019：公司成立')).toEqual({ date: '2019', text: '公司成立' });
    expect(parseMilestone('2023 年 5 月 发布 X1')).toEqual({ date: '2023年5月', text: '发布 X1' });
    expect(parseMilestone('公司成立')).toBeNull();
    expect(toBullets([{ text: '影像：一英寸大底', level: 0 }, { text: '续航', level: 0 }, { text: '两天一充', level: 1 }])).toEqual([
      { head: '影像', desc: '一英寸大底' }, { head: '续航', desc: '两天一充' },
    ]);
  });
});

describe('选智能页面', () => {
  const kinds = (s: Slide, i = 3, n = 10) => {
    const r = suggestSmartPage(s, at(i, n));
    return r && { effect: r.effect, variant: r.variant };
  };

  it('只有标题：第一页是标题页，章节号是章节页，引号是金句，最后的"谢谢"是收尾页，其他是大字页', () => {
    expect(kinds(page([text('星河 X1 发布会', 0.5, 1), text('2026 秋季', 0.25, 0)]), 0)).toEqual({ effect: 'title', variant: undefined });
    expect(suggestSmartPage(page([text('第二章 产品细节', 0.5, 1)]), at(4))!.props).toMatchObject({ number: '第二章', title: '产品细节' });
    expect(kinds(page([text('“设计是怎么工作的”', 0.5, 1), text('乔布斯', 0.2, 0)]))!.effect).toBe('quote');
    expect(kinds(page([text('谢谢', 0.6, 0)]), 9, 10)!.effect).toBe('outro');
    expect(kinds(page([text('重新定义影像', 0.6, 0)]))!.effect).toBe('headline');
  });

  it('条目：带数字 → 数字页；带年份 → 时间线；两到五条 → 要点；太多 → 不换', () => {
    const list = (lines: string[]) => page([text('标题', 0.5, 2.5), text(lines.join('\n'), 0.25, 0)]);
    expect(kinds(list(['销量 120 万台', '好评率 98%', '覆盖 36 个国家']))!.effect).toBe('stats');
    expect(kinds(list(['2019：成立', '2021：首款产品', '2023：破百万']))!.effect).toBe('timeline');
    expect(kinds(list(['影像：一英寸大底', '续航：两天一充', '性能：新芯片']))).toEqual({ effect: 'bullets', variant: undefined });
    expect(kinds(list(['一', '二', '三', '四']))).toEqual({ effect: 'bullets', variant: 'rows' });
    expect(kinds(list(['1', '2', '3', '4', '5', '6'].map((n) => `第 ${n} 条要点很长很长很长很长很长很长很长很长很长很长很长很长很长很长很长`)))).toBeNull();
  });

  it('图片：整页大图 → 大图页；图加字 → 图文页（图在哪边就选哪种版式）', () => {
    expect(kinds(page([image(11.2, 6.3), text('夜景', 0.4, -2)]))!.effect).toBe('photo');
    expect(kinds(page([image(5, 3, -3), text('设计', 0.5, 2.5), text('一体成型', 0.25, 0)]))).toEqual({ effect: 'imagetext', variant: 'left' });
    expect(kinds(page([image(5, 3, 3), text('设计', 0.5, 2.5)]))).toEqual({ effect: 'imagetext', variant: 'right' });
  });

  it('图表：单系列 → 数据图表页；多系列、表格 → 不换', () => {
    const chart = (series: number): ChartObject => ({
      id: 'c', kind: 'chart', x: 0, y: 0, w: 6, h: 4, chart: 'column',
      data: { categories: ['Q1', 'Q2', 'Q3'], series: Array.from({ length: series }, (_, i) => ({ name: `s${i}`, values: [1, 2, 3] })) },
    });
    const one = suggestSmartPage(page([text('营收', 0.5, 2.5), chart(1)]), at(3))!;
    expect(one.effect).toBe('chart');
    expect(one.props).toMatchObject({ title: '营收', chartType: 'bar', data: [{ label: 'Q1', value: 1 }, { label: 'Q2', value: 2 }, { label: 'Q3', value: 3 }] });
    expect(suggestSmartPage(page([chart(2)]), at(3))).toBeNull();
    const table: SlideObject = { id: 't', kind: 'table', x: 0, y: 0, w: 4, cols: [1], rows: [0.5], cells: [[{ text: richFromPlain('a') }]] };
    expect(suggestSmartPage(page([text('参数', 0.5, 2), table]), at(3))).toBeNull();
  });
});

describe('保持原样的页说明原因', () => {
  it('自己摆了好几个图形、条目太多', () => {
    const drawn = page([text('立即预约', 0.4, 2), createShape('ellipse'), createShape('arrow-right'), createLine('arrow')]);
    expect(planStagify(drawn, at(3))).toEqual({ keep: '自己摆的图形比较多，保留原来的排版' });
    // 一两条装饰线不算
    expect('suggestion' in planStagify(page([text('重新定义影像', 0.6, 0), createLine('line')]), at(3))).toBe(true);
    const many = page([text('标题', 0.5, 2.5), text(['一', '二', '三', '四', '五', '六'].join('\n'), 0.25, 0)]);
    expect(planStagify(many, at(3))).toEqual({ keep: '有 6 条，要点页最多放 5 条' });
  });
});

describe('换成智能页面', () => {
  it('保留 id 和备注，去掉元素、背景、单页风格、转场；没给的文字填空（不露出示例文字）', () => {
    const s = page([text('设计', 0.5, 2.5), text('一体成型', 0.25, 0)], {
      notes: '讲稿', look: 'mono', background: { kind: 'color', color: '#000000' }, transition: { preset: 'crossfade', duration: 0.2 },
    });
    const next = stagifySlide(s, suggestSmartPage(s, at(3))!);
    expect(next).toMatchObject({ id: s.id, effect: 'headline', notes: '讲稿', props: { title: '设计', subtitle: '一体成型', kicker: '' } });
    expect(next.objects).toBeUndefined();
    expect(next.background).toBeUndefined();
    expect(next.look).toBeUndefined();
    expect(next.transition).toBeUndefined();
  });

  it('命令：只换选中的页，顺便换整份风格，一步撤销', () => {
    const a = page([text('开场', 0.5, 0)]);
    const b = page([text('不换', 0.5, 0)]);
    const doc = createPresentation({ slides: [a, b] });
    const after = stagifySlides(new Map([[a.id, suggestSmartPage(a, at(0, 2))!]]), 'classic').run(doc);
    expect(after.slides.map((s) => s.effect)).toEqual(['title', 'blank']);
    expect(after.slides[1]).toBe(b);
    expect(after.theme.look).toBe('classic');
  });
});
