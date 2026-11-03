import { describe, expect, it } from 'vitest';
import type { Presentation, ShapeObject, Slide, TableObject, TextObject } from '../src/core/model/types';
import { createPresentation, createSlide } from '../src/core/model/factory';
import { normalizePresentation } from '../src/core/model/validate';
import { createLine, createShape, createText } from '../src/core/objects';
import { applyFormat, copyFormat } from '../src/core/objects/format';
import { richFromPlain, plainText } from '../src/core/richtext/rich';
import { sectionRanges } from '../src/core/sections';
import { findAll, replaceAll, replaceMatch } from '../src/core/find';
import { gridLines, guideTargets, guideToScreen, screenToGuide } from '../src/core/layout';
import {
  addGuide, addSection, duplicateSlides, moveGuide, moveSection, moveSlide, moveSlides, pasteFormat, removeGuide, removeSection,
  removeSectionWithSlides, removeSlides, renameSection, setSlidesHidden, setSlidesTransition,
} from '../src/core/commands';
import { EditorStore } from '../src/core/store/EditorStore';
import { nextShownIndex, withoutHidden } from '../src/core/model/queries';
import { toHex } from '../src/app/state/eyedropper';

/** v1.15：编辑效率——分节、批量改页面、隐藏页、参考线、查找替换、格式刷 */

const deck = (n: number): Presentation => createPresentation({ slides: Array.from({ length: n }, (_, i) => createSlide('title', { title: `第${i + 1}页`, subtitle: '' })) });
const ids = (d: Presentation) => d.slides.map((s) => s.id);
/** 每节的名字和页（用页的标题表示） */
const layout = (d: Presentation) => sectionRanges(d).map((r) => `${r.section.name}:${d.slides.slice(r.from, r.to).map((s) => String(s.props.title).replace(/\D/g, '')).join(',')}`);

describe('分节', () => {
  it('在中间加第一个分节时，前面的页自动成为默认节；同一页不能开两节', () => {
    const d0 = deck(5);
    const d1 = addSection(d0.slides[2].id, '产品').run(d0);
    expect(layout(d1)).toEqual(['默认节:1,2', '产品:3,4,5']);
    expect(addSection(d0.slides[2].id, '又一节').run(d1)).toBe(d1);
    const d2 = addSection(d0.slides[4].id, '  价格  ').run(d1);
    expect(layout(d2)).toEqual(['默认节:1,2', '产品:3,4', '价格:5']);
  });

  it('删掉或挪走一节的第一页，这一节从下一页开始；一节的页都没了，这一节也没了', () => {
    let d = deck(6);
    d = addSection(d.slides[2].id, 'B').run(d);
    d = addSection(d.slides[4].id, 'C').run(d);
    const [, , s3, s4, s5] = ids(d);
    expect(layout(removeSlides([s3]).run(d))).toEqual(['默认节:1,2', 'B:4', 'C:5,6']);
    expect(layout(removeSlides([s3, s4]).run(d))).toEqual(['默认节:1,2', 'C:5,6']);
    // 把 B 的第一页挪到最后：它归到 C，B 从第 4 页开始
    expect(layout(moveSlide(s3, 5).run(d))).toEqual(['默认节:1,2', 'B:4', 'C:5,6,3']);
    // 挪到最前面：归到第一节
    expect(layout(moveSlides([s5], d.slides[0].id).run(d))).toEqual(['默认节:5,1,2', 'B:3,4', 'C:6']);
  });

  it('改名、删除节（页并到上一节）、连页一起删、整节上下移动', () => {
    let d = deck(5);
    d = addSection(d.slides[2].id, 'B').run(d);
    d = addSection(d.slides[3].id, 'C').run(d);
    const [first, b, c] = d.sections!.map((s) => s.id);
    expect(layout(renameSection(b, '产品').run(d))).toEqual(['默认节:1,2', '产品:3', 'C:4,5']);
    expect(layout(removeSection(b).run(d))).toEqual(['默认节:1,2,3', 'C:4,5']);
    expect(layout(removeSection(first).run(d))).toEqual(['B:1,2,3', 'C:4,5']);
    expect(layout(removeSectionWithSlides(c).run(d))).toEqual(['默认节:1,2', 'B:3']);
    expect(layout(moveSection(c, -1).run(d))).toEqual(['默认节:1,2', 'C:4,5', 'B:3']);
    expect(layout(moveSection(first, 1).run(d))).toEqual(['B:3', '默认节:1,2', 'C:4,5']);
    // 只剩默认节就是不分节
    expect(removeSection(c).run(removeSection(b).run(d)).sections).toBeUndefined();
  });

  it('打开文件时修好分节：开始页不存在的去掉，按页面顺序排好，补上第一页开始的那一节', () => {
    const d = deck(4);
    const fixed = normalizePresentation({ ...d, sections: [
      { id: 'x', name: 'X', start: d.slides[3].id }, { id: 'y', name: '', start: 'missing' }, { id: 'z', name: 'Z', start: d.slides[1].id },
    ] });
    expect(layout(fixed)).toEqual(['默认节:1', 'Z:2,3', 'X:4']);
  });
});

describe('批量改页面', () => {
  it('多页一起移动（保持先后）、复制、删除（至少留一页）', () => {
    const d = deck(5);
    const [a, b, c, dd, e] = ids(d);
    expect(ids(moveSlides([a, c], e).run(d))).toEqual([b, dd, a, c, e]);
    expect(ids(moveSlides([b, dd], null).run(d))).toEqual([a, c, e, b, dd]);
    // 落点自己也在被挪的页里：放到它后面第一页不被挪的页前面
    expect(ids(moveSlides([c, dd], dd).run(d))).toEqual([a, b, c, dd, e]);
    expect(duplicateSlides([a, c]).run(d).slides).toHaveLength(7);
    expect(ids(removeSlides(ids(d)).run(d))).toEqual([a]);
    const store = new EditorStore(d);
    store.dispatch(removeSlides([b, c]));
    expect(store.getState().selectedId).toBe(dd);
  });

  it('隐藏页：可以批量隐藏、取消隐藏，打开文件时保留', () => {
    const d = deck(3);
    const hidden = setSlidesHidden([d.slides[1].id, d.slides[2].id], true).run(d);
    expect(hidden.slides.map((s) => !!s.hidden)).toEqual([false, true, true]);
    expect(normalizePresentation(hidden).slides[1].hidden).toBe(true);
    expect(setSlidesHidden([d.slides[1].id], false).run(hidden).slides[1]).not.toHaveProperty('hidden');
    const t = setSlidesTransition(ids(d), { preset: 'crossfade', duration: 0.5 }).run(d);
    expect(t.slides.every((s) => s.transition?.preset === 'crossfade')).toBe(true);
  });
});

describe('参考线和网格', () => {
  it('参考线存舞台坐标，和画面坐标互相换算；可以加、拖、删（加和拖合成一步撤销）', () => {
    const f = { w: 11.2, h: 6.3 };
    expect(guideToScreen({ axis: 'x', at: 2.8 }, f)).toBeCloseTo(0.75);
    expect(guideToScreen({ axis: 'y', at: 1.575 }, f)).toBeCloseTo(0.25);
    expect(screenToGuide('y', 0.25, f)).toBeCloseTo(1.575);
    const store = new EditorStore(deck(1));
    store.dispatch(addGuide('x', 1, 'g1'));
    store.dispatch(moveGuide('g1', 2.5));
    expect(store.getState().doc.guides).toEqual([{ id: 'g1', axis: 'x', at: 2.5 }]);
    expect(guideTargets(store.getState().doc.guides, f)).toEqual({ x: [0.5 + 2.5 / 11.2], y: [] });
    store.undo();
    expect(store.getState().doc.guides).toBeUndefined();
    store.redo();
    store.dispatch(removeGuide('g1'));
    expect(store.getState().doc.guides).toBeUndefined();
  });

  it('网格从画面中心往两边排开，中线一定在网格上', () => {
    const g = gridLines(60, { width: 1920, height: 1080 });
    expect(g.x).toContain(0.5);
    expect(g.y).toContain(0.5);
    expect(g.x[1] - g.x[0]).toBeCloseTo(60 / 1920);
    expect(g.x.every((v) => v >= 0 && v <= 1)).toBe(true);
  });
});

describe('查找和替换', () => {
  function sample(): Presentation {
    const text = { ...createText('body'), text: [{ runs: [{ text: '新品 ', bold: true }, { text: 'Nova X1', color: '#ff0000' }] }] } as TextObject;
    const table: TableObject = { id: 't1', kind: 'table', x: 0, y: 0, w: 4, cols: [0.5, 0.5], rows: [0.5], cells: [[{ text: richFromPlain('Nova') }, { text: richFromPlain('nova pro') }]] };
    const a: Slide = { ...createSlide('bullets', { title: 'Nova 发布会', items: [{ head: '影像', desc: 'NOVA 影像系统' }] }), notes: '先讲 Nova 的定位' };
    const b: Slide = { ...createSlide('blank'), objects: [text, table] };
    return createPresentation({ slides: [a, b] });
  }

  it('页面文字、列表条目、文本框、表格、备注都找得到；可以区分大小写、全字匹配', () => {
    const d = sample();
    const all = findAll(d, 'nova');
    expect(all.map((m) => m.where)).toEqual(['标题', '要点 1 · 描述', '备注', expect.stringMatching(/^文本框/), '表格 第 1 行第 1 列', '表格 第 1 行第 2 列']);
    expect(findAll(d, 'Nova', { matchCase: true })).toHaveLength(4);
    expect(findAll(d, 'Nova X', { wholeWord: true })).toHaveLength(0);
    expect(findAll(d, 'Nova X1', { wholeWord: true })[0]).toMatchObject({ slideIndex: 1, before: '新品 ', match: 'Nova X1' });
  });

  it('替换一处保留原来的格式；全部替换一步完成，查找之后改过的地方不会换错', () => {
    const d = sample();
    const m = findAll(d, 'Nova X1')[0];
    const one = replaceMatch(m, 'Nova X2').run(d);
    const runs = (one.slides[1].objects![0] as TextObject).text[0].runs;
    expect(runs).toEqual([{ text: '新品 ', bold: true }, { text: 'Nova X2', color: '#ff0000' }]);
    // 文字已经变了：不再替换
    expect(replaceMatch(m, 'Z').run(one)).toBe(one);
    const all = replaceAll('nova', '星河').run(d);
    expect(all.slides[0].props.title).toBe('星河 发布会');
    expect(all.slides[0].notes).toBe('先讲 星河 的定位');
    expect(plainText((all.slides[1].objects![1] as TableObject).cells[0][1].text)).toBe('星河 pro');
    expect(findAll(all, 'nova')).toHaveLength(0);
  });
});

describe('格式刷', () => {
  it('形状刷到形状：填充、描边、投影、文字格式；内容和位置不变', () => {
    const src: ShapeObject = { ...createShape('rect'), fill: '#ff0000', stroke: { color: '#000000', width: 0.03 }, text: richFromPlain('A', { bold: true }), textStyle: { size: 0.3, color: '#ffffff' } };
    const dst: ShapeObject = { ...createShape('ellipse'), x: 3, text: richFromPlain('BB') };
    const out = applyFormat(dst, copyFormat(src)) as ShapeObject;
    expect(out).toMatchObject({ shape: 'ellipse', x: 3, fill: '#ff0000', stroke: { width: 0.03 }, textStyle: { size: 0.3 } });
    expect(out.text![0].runs[0]).toEqual({ text: 'BB', bold: true });
  });

  it('跨种类只刷用得上的方面；线条的描边刷到形状上保持形状的线宽', () => {
    const line = { ...createLine('arrow'), stroke: { color: '#00ff00', width: 0.01, dash: 'dash' as const } };
    const shape: ShapeObject = { ...createShape('rect'), stroke: { color: '#000000', width: 0.05 } };
    expect((applyFormat(shape, copyFormat(line)) as ShapeObject).stroke).toEqual({ color: '#00ff00', width: 0.05, dash: 'dash' });
    const text = createText('body', '标题');
    const styled: TextObject = { ...createText('title', 'X'), style: { size: 0.6, weight: 700, color: 'accent' } };
    const painted = applyFormat(text, copyFormat(styled)) as TextObject;
    expect(painted.style).toEqual(styled.style);
    expect(plainText(painted.text)).toBe('标题');
    // 图片刷不到文本框上
    expect(applyFormat(text, copyFormat({ id: 'i', kind: 'image', src: 'data:', x: 0, y: 0, w: 1, h: 1, opacity: 1 }))).toBe(text);
  });

  it('命令：一次刷多个，锁定的不刷，一步撤销', () => {
    const a: ShapeObject = { ...createShape('rect'), fill: '#123456' };
    const b = createShape('rect');
    const c: ShapeObject = { ...createShape('rect'), locked: true };
    const d = createPresentation({ slides: [{ ...createSlide('blank'), objects: [a, b, c] }] });
    const after = pasteFormat(d.slides[0].id, [b.id, c.id], copyFormat(a)).run(d);
    const [, nb, nc] = after.slides[0].objects as ShapeObject[];
    expect(nb.fill).toBe('#123456');
    expect(nc.fill).toBe(c.fill);
  });
});

describe('隐藏页的放映和导出', () => {
  it('放映翻页跳过隐藏的页，前后都没有可放的页时返回 -1', () => {
    const d = deck(4);
    const h = setSlidesHidden([d.slides[1].id, d.slides[3].id], true).run(d);
    expect(nextShownIndex(h, 0, 1)).toBe(2);
    expect(nextShownIndex(h, 2, -1)).toBe(0);
    expect(nextShownIndex(h, 2, 1)).toBe(-1);
  });

  it('导出去掉隐藏的页；全都隐藏时原样导出', () => {
    const d = deck(3);
    expect(withoutHidden(setSlidesHidden([d.slides[0].id], true).run(d)).slides.map((s) => s.id)).toEqual(ids(d).slice(1));
    const all = setSlidesHidden(ids(d), true).run(d);
    expect(withoutHidden(all)).toBe(all);
  });
});

describe('拖进某一节', () => {
  it('拖到一节第一页的前面：成为这一节的开头；不指定节时跟着前一页所在的节', () => {
    let d = deck(5);
    const [a, b, c, e, f] = ids(d);
    d = addSection(e, '附录').run(d);
    const appendix = d.sections!.find((x) => x.name === '附录')!.id;
    const into = moveSlides([b], e, { section: appendix }).run(d);
    expect(layout(into)).toEqual(['默认节:1,3', '附录:2,4,5']);
    const stay = moveSlides([b], e).run(d);
    expect(layout(stay)).toEqual(['默认节:1,3,2', '附录:4,5']);
    expect(ids(stay)).toEqual([a, c, b, e, f]);
  });
});

describe('取色器', () => {
  it('系统取色器返回的颜色统一成 #rrggbb', () => {
    expect(toHex('#A1B2C3')).toBe('#a1b2c3');
    expect(toHex('rgb(255, 0, 16)')).toBe('#ff0010');
    expect(toHex('rgba(1 2 3 / 0.5)')).toBe('#010203');
    expect(toHex('red')).toBeNull();
  });
});
