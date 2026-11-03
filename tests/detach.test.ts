import { describe, expect, it } from 'vitest';
import type { ChartObject, ImageObject, Slide, TextObject } from '../src/core/model/types';
import { createSlide } from '../src/core/model/factory';
import { EffectCatalog } from '../src/core/effects/catalog';
import { elementsOf } from '../src/core/effects/types';
import { createText } from '../src/core/objects';
import { detachSlide, fitSize, isCentered, textEm, type StageRect } from '../src/core/detach';
import { replaceSlide } from '../src/core/commands';
import { createPresentation } from '../src/core/model/factory';

/** v1.14：智能页面拆成自由元素 */

/** 给每个元素一个框：从上往下排开 */
function rectsFor(slide: Slide): Map<string, StageRect> {
  const meta = EffectCatalog.require(slide.effect);
  return new Map(elementsOf(meta, slide.props, slide.variant).map((el, i) => [el.key, { x: 0, y: 2 - i * 1.2, w: 6, h: 1 }]));
}
const detach = (s: Slide) => detachSlide(s, EffectCatalog.require(s.effect), rectsFor(s));
const texts = (s: Slide) => (s.objects ?? []).filter((o): o is TextObject => o.kind === 'text').map((o) => o.text.map((p) => p.runs.map((r) => r.text).join('')).join('\n'));

describe('拆成自由元素', () => {
  it('标题页：标题、副标题变成文本框，位置就是量到的框；装饰线去掉', () => {
    const s = createSlide('title', { title: '重新定义影像', subtitle: '2026 秋季' });
    const { slide, count, dropped } = detach(s);
    expect(slide.effect).toBe('blank');
    expect(count).toBe(2);
    expect(dropped).toEqual(['装饰线']);
    expect(texts(slide)).toEqual(['重新定义影像', '2026 秋季']);
    const [title, sub] = slide.objects as TextObject[];
    expect(title.style).toMatchObject({ font: 'heading', weight: 700, color: 'heading', align: 'center' });
    expect(sub.style).toMatchObject({ font: 'body', weight: 400 });
    expect(title.y).toBeGreaterThan(sub.y);
    // 入场按原来的先后顺序
    expect(title.motion!.delay!).toBeLessThan(sub.motion!.delay!);
  });

  it('列表元素：要点的标题加说明、数字加单位、时间线的时间加事件', () => {
    const bullets = detach(createSlide('bullets', { title: '三大突破', items: [{ head: '影像', desc: '一英寸' }, { head: '续航', desc: '两天' }] })).slide;
    expect(texts(bullets)).toEqual(['三大突破', '影像\n一英寸', '续航\n两天']);
    const stats = detach(createSlide('stats', { title: '这一年', items: [{ prefix: '', value: 98.6, decimals: 1, unit: '%', label: '好评率' }, { prefix: '¥', value: 12, decimals: 0, unit: '亿', label: '营收' }] })).slide;
    expect(texts(stats)).toEqual(['这一年', '98.6%\n好评率', '¥12亿\n营收']);
    const second = (stats.objects![1] as TextObject).text[1].runs[0];
    expect(second.size! / (stats.objects![1] as TextObject).style.size).toBeCloseTo(0.42, 1);
  });

  it('图表页 → 图表元素（数据照搬）；有头像的成员 → 圆形头像加名字', () => {
    const chart = detach(createSlide('chart', { title: '营收', chartType: 'line', data: [{ label: 'Q1', value: 3 }, { label: 'Q2', value: 5 }], unit: '亿' })).slide;
    const c = chart.objects!.find((o): o is ChartObject => o.kind === 'chart')!;
    expect(c).toMatchObject({ chart: 'line', data: { categories: ['Q1', 'Q2'], series: [{ values: [3, 5] }] }, options: { unit: '亿' } });
    const team = detach(createSlide('team', { title: '团队', members: [{ photo: 'data:image/png;base64,AA', name: '张三', role: 'CEO' }] })).slide;
    const img = team.objects!.find((o): o is ImageObject => o.kind === 'image')!;
    expect(img.radius).toBeCloseTo(img.w / 2);
    expect(texts(team)).toContain('张三\nCEO');
  });

  it('保留背景、转场、备注和自由元素（放在上层），去掉效果元素上的点击动画', () => {
    const own = createText('body', '我加的字');
    const s: Slide = {
      ...createSlide('title', { title: 'A', subtitle: 'B' }), notes: '讲稿', background: { kind: 'color', color: '#000000' },
      objects: [own], builds: [{ id: 'b1', ref: 'title', kind: 'enter', preset: 'rise', start: 'click' }, { id: 'b2', ref: `obj:${own.id}`, kind: 'enter', preset: 'rise', start: 'click' }],
    };
    const { slide } = detach(s);
    expect(slide.objects![slide.objects!.length - 1]).toBe(own);
    expect(slide).toMatchObject({ id: s.id, notes: '讲稿', background: { kind: 'color', color: '#000000' } });
    expect(slide.builds!.map((b) => b.id)).toEqual(['b2']);
    const doc = createPresentation({ slides: [s] });
    expect(replaceSlide(slide, '拆成自由元素').run(doc).slides[0]).toBe(slide);
  });

  it('量到了每一行：字号、说明文字比例、位置都照着量到的来', () => {
    const s = createSlide('bullets', { title: '三大突破', items: [{ head: '影像', desc: '一英寸' }] });
    const rects = rectsFor(s);
    // 第一张卡片：标题一行高 0.54（字号 0.4），说明一行高 0.27（字号 0.2），左边从 -5 开始
    rects.set('card1', { x: 0, y: 0, w: 6, h: 1, lines: [
      { x: -4, y: 0.3, w: 2, h: 0.54, size: 0.4 },
      { x: -4.25, y: -0.2, w: 1.5, h: 0.27, size: 0.2 },
    ] });
    const { slide } = detachSlide(s, EffectCatalog.require(s.effect), rects);
    const item = slide.objects![1] as TextObject;
    expect(item.style.size).toBeCloseTo(0.4, 3);
    expect(item.text[1].runs[0].size).toBeCloseTo(0.2, 3);
    expect(item.style.align).toBe('left');
    expect(item.x - item.w / 2).toBeCloseTo(-5, 3);
    expect(item.y).toBeCloseTo((0.57 + -0.335) / 2, 3);
  });

  it('图文分栏：标题上面的小标签单独拆成一个文本框（最上面那一行）', () => {
    const s = createSlide('imagetext', { tag: '夜景模式', title: '把夜晚拍成白天', body: '说明' });
    const rects = rectsFor(s);
    rects.set('title', { x: 2, y: 1, w: 4, h: 1.4, lines: [
      { x: 1.5, y: 1.5, w: 3, h: 0.5, size: 0.22 },
      { x: 2, y: 0.6, w: 4, h: 0.8, size: 0.6 },
    ] });
    const { slide } = detachSlide(s, EffectCatalog.require(s.effect), rects);
    expect(texts(slide).slice(0, 2)).toEqual(['夜景模式', '把夜晚拍成白天']);
    const [tag, title] = slide.objects as TextObject[];
    expect(tag.style).toMatchObject({ color: 'accent', weight: 700 });
    expect(tag.y).toBeCloseTo(1.5);
    expect(title.style.size).toBeCloseTo(0.6);
    expect(title.y).toBeCloseTo(0.6);
  });

  it('居中还是靠左：看量到的各行是中心对齐还是左边对齐；数字的单位小一号、强调色', () => {
    const line = (x: number, w: number) => ({ x, y: 0, w, h: 0.5, size: 0.4 });
    expect(isCentered({ x: 4, y: 0, w: 3, h: 1, lines: [line(4, 3), line(4, 1.5)] })).toBe(true);
    expect(isCentered({ x: 4, y: 0, w: 3, h: 1, lines: [line(4, 3), line(3.25, 1.5)] })).toBe(false);
    expect(isCentered({ x: 0, y: 0, w: 3, h: 1 })).toBe(true);
    const stats = detach(createSlide('stats', { title: '这一年', items: [{ prefix: '', value: 320, decimals: 0, unit: '万', label: '用户' }] })).slide;
    const runs = (stats.objects![1] as TextObject).text[0].runs;
    expect(runs.map((r) => r.text)).toEqual(['320', '万']);
    expect(runs[1]).toMatchObject({ color: 'accent' });
    expect(runs[1].size! / (stats.objects![1] as TextObject).style.size).toBeCloseTo(0.42, 2);
  });

  it('字号：按框宽换行后正好放得下', () => {
    expect(textEm('影像')).toBe(2);
    expect(textEm('AB')).toBeCloseTo(1.12);
    // 4 个字、框宽 2：一行放得下时字高受框高限制
    expect(fitSize('四个汉字', undefined, 4, 0.65, 0.6)).toBeCloseTo(0.5, 2);
    // 框很窄时要折行，字号跟着变小
    const narrow = fitSize('四个汉字', undefined, 1, 2.6, 0.6);
    expect(Math.ceil((4 * narrow) / 1) * narrow * 1.3).toBeLessThanOrEqual(2.6 + 1e-6);
  });
});
