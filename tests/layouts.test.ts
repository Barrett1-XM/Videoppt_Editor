import { describe, expect, it } from 'vitest';
import { EditorStore } from '../src/core/store/EditorStore';
import { createPresentation, createSlide } from '../src/core/model/factory';
import { EffectCatalog, slideElements } from '../src/core/effects/catalog';
import { allElementKeys, elementsOf, fieldsFor, isListField, resolveVariant } from '../src/core/effects/types';
import { normalizeProps } from '../src/core/effects/props';
import { normalizePresentation } from '../src/core/model/validate';
import { parseProject } from '../src/core/io/projectFile';
import {
  addListItem, changeSlideEffect, moveListItem, removeListItem, setElementLayout, setElementMotion, setListItemProp, setSlideLook, setSlideVariant,
} from '../src/core/commands';
import { breakLines } from '../src/engine/kit/text';

const store = (effect: string, props?: Record<string, unknown>) => {
  const s = new EditorStore(createPresentation({ title: 't', slides: [createSlide(effect, props as never)] }));
  return { s, id: s.getState().doc.slides[0].id, slide: () => s.getState().doc.slides[0] };
};

describe('版式', () => {
  it('每种页面至少一个版式，示意图的每一块都在画面里，版式 id 不重复', () => {
    for (const m of EffectCatalog.list()) {
      expect(m.variants.length, m.type).toBeGreaterThan(0);
      expect(new Set(m.variants.map((v) => v.id)).size, m.type).toBe(m.variants.length);
      for (const v of m.variants) for (const b of v.sketch) {
        expect(b.x >= 0 && b.y >= 0 && b.x + b.w <= 1.001 && b.y + b.h <= 1.001, `${m.type}/${v.id}`).toBe(true);
      }
    }
  });

  it('20 种页面（含空白页）、55 个版式', () => {
    const metas = EffectCatalog.list();
    expect(metas).toHaveLength(20);
    expect(metas.reduce((n, m) => n + m.variants.length, 0)).toBe(55);
  });

  it('不认识的版式按第一个处理；默认版式不写进文件', () => {
    const meta = EffectCatalog.require('bullets');
    expect(resolveVariant(meta, 'nope')).toBe('cards');
    expect(createSlide('bullets', {}, { variant: 'cards' }).variant).toBeUndefined();
    expect(createSlide('bullets', {}, { variant: 'rows' }).variant).toBe('rows');
    const doc = createPresentation({ title: 't', slides: [{ ...createSlide('bullets'), variant: 'zzz' }] });
    expect(normalizePresentation(doc).slides[0].variant).toBeUndefined();
  });

  it('换版式会清掉元素的位置微调，保留换过的入场动画；换回默认版式不留字段', () => {
    const { s, id, slide } = store('bullets');
    s.dispatch(setElementLayout(id, 'title', { dx: 1 }));
    s.dispatch(setElementMotion(id, 'card1', { preset: 'pop' }));
    s.dispatch(setSlideVariant(id, 'rows'));
    expect(slide().variant).toBe('rows');
    expect(slide().elements).toBeUndefined();
    expect(slide().motions?.card1).toEqual({ preset: 'pop' });
    s.dispatch(setSlideVariant(id, 'cards'));
    expect('variant' in slide()).toBe(false);
  });

  it('只在某个版式里用到的字段和元素，换到别的版式时不显示', () => {
    const quote = EffectCatalog.require('quote');
    expect(fieldsFor(quote, 'center').map((f) => f.key)).not.toContain('photo');
    expect(fieldsFor(quote, 'portrait').map((f) => f.key)).toContain('photo');
    expect(elementsOf(quote, {}, 'center').map((e) => e.key)).toEqual(['quote', 'author']);
    expect(elementsOf(quote, {}, 'portrait').map((e) => e.key)).toEqual(['photo', 'quote', 'author']);
  });

  it('换页面类型时，同名同类的内容带过去，版式重置', () => {
    const { s, id, slide } = store('bullets');
    s.dispatch(setSlideVariant(id, 'rows'));
    const title = slide().props.title;
    s.dispatch(changeSlideEffect(id, 'stats'));
    expect(slide().effect).toBe('stats');
    expect(slide().props.title).toBe(title);
    expect(slide().variant).toBeUndefined();
    // bullets.items 的条目字段和 stats.items 不一样，按 stats 的字段规范化
    expect(Object.keys((slide().props.items as object[])[0]).sort()).toEqual(['decimals', 'label', 'prefix', 'unit', 'value']);
  });
});

describe('本页风格', () => {
  it('设置、清除，不认识的风格当作没设置', () => {
    const { s, id, slide } = store('title');
    s.dispatch(setSlideLook(id, 'pop'));
    expect(slide().look).toBe('pop');
    s.dispatch(setSlideLook(id, undefined));
    expect('look' in slide()).toBe(false);
    s.dispatch(setSlideLook(id, 'not-a-look'));
    expect('look' in slide()).toBe(false);
  });
});

describe('列表内容', () => {
  it('元素按条数展开，名字带序号；所有可能的元素名按最多条数列出', () => {
    const bullets = EffectCatalog.require('bullets');
    const items = [{ head: 'a', desc: '' }, { head: 'b', desc: '' }];
    expect(elementsOf(bullets, { items }, undefined).map((e) => e.key)).toEqual(['title', 'card1', 'card2']);
    expect(allElementKeys(bullets)).toEqual(['title', 'card1', 'card2', 'card3', 'card4', 'card5']);
    const e = elementsOf(bullets, { items }, undefined);
    expect(e[2].enterAt).toBeGreaterThan(e[1].enterAt);
  });

  it('添加、删除受最少 / 最多条数限制', () => {
    const { s, id, slide } = store('bullets');
    const count = () => (slide().props.items as unknown[]).length;
    expect(count()).toBe(3);
    s.dispatch(addListItem(id, 'items'));
    s.dispatch(addListItem(id, 'items'));
    s.dispatch(addListItem(id, 'items'));
    expect(count()).toBe(5);
    for (let i = 0; i < 5; i++) s.dispatch(removeListItem(id, 'items', 0));
    expect(count()).toBe(2);
    expect(slideElements(slide()).map((e) => e.key)).toEqual(['title', 'card1', 'card2']);
  });

  it('移动、删除条目时，元素的微调和入场动画跟着条目走', () => {
    const { s, id, slide } = store('bullets');
    s.dispatch(setElementLayout(id, 'card1', { dx: 1 }));
    s.dispatch(setElementMotion(id, 'card3', { preset: 'pop' }));
    s.dispatch(moveListItem(id, 'items', 0, 2)); // 第 1 条移到最后
    expect(slide().elements).toEqual({ card3: { dx: 1 } });
    expect(slide().motions).toEqual({ card2: { preset: 'pop' } });
    s.dispatch(removeListItem(id, 'items', 1)); // 删掉带动画的那条
    expect(slide().motions).toBeUndefined();
    expect(slide().elements).toEqual({ card2: { dx: 1 } });
  });

  it('在中间插入一条，后面条目的微调往后挪', () => {
    const { s, id, slide } = store('bullets');
    s.dispatch(setElementLayout(id, 'card2', { dy: -1 }));
    s.dispatch(addListItem(id, 'items', 0)); // 加在第 1 条后面
    expect((slide().props.items as { head: string }[])[1].head).toBe('');
    expect(slide().elements).toEqual({ card3: { dy: -1 } });
  });

  it('改一条的一个字段，连续输入合并成一步撤销', () => {
    const { s, id, slide } = store('bullets');
    const before = (slide().props.items as { head: string }[])[0].head;
    s.dispatch(setListItemProp(id, 'items', 0, 'head', '一'));
    s.dispatch(setListItemProp(id, 'items', 0, 'head', '一二'));
    expect((slide().props.items as { head: string }[])[0].head).toBe('一二');
    s.undo();
    expect((slide().props.items as { head: string }[])[0].head).toBe(before);
  });
});

describe('内容规范化', () => {
  it('列表：补足最少条数、截掉超出的、条目里多余的字段丢掉、数字夹在范围内', () => {
    const stats = EffectCatalog.require('stats');
    const p = normalizeProps(stats, { title: 5, items: [{ value: '12', decimals: 9, junk: 1 }] });
    expect(p.title).toBe('5');
    const items = p.items as Record<string, unknown>[];
    expect(items).toHaveLength(2);
    expect(items[0]).toEqual({ prefix: '', value: 12, decimals: 3, unit: '', label: '' });
    const many = normalizeProps(stats, { items: Array.from({ length: 9 }, () => ({ value: 1 })) });
    expect(many.items).toHaveLength(4);
  });

  it('没声明的字段丢掉，缺的字段用默认值', () => {
    const meta = EffectCatalog.require('section');
    const p = normalizeProps(meta, { title: '自定义', h1: 'x' });
    expect(p).toEqual({ number: meta.defaults.number, title: '自定义', subtitle: meta.defaults.subtitle });
  });

  it('所有效果的默认内容都已经是规范的', () => {
    for (const m of EffectCatalog.list()) expect(normalizeProps(m, m.defaults), m.type).toEqual(m.defaults);
  });

  it('列表字段的每一条只用基础类型（不能嵌套列表）', () => {
    for (const m of EffectCatalog.list()) for (const f of m.fields.filter(isListField)) {
      for (const sub of f.fields) expect(['text', 'textarea', 'number', 'select', 'color', 'image'], `${m.type}.${f.key}.${sub.key}`).toContain(sub.kind);
    }
  });
});

describe('旧文件升级（v4 → v5）', () => {
  it('编号字段变成列表，末尾空的条目去掉、再补足最少条数', () => {
    const v4 = {
      schemaVersion: 4, title: '旧', theme: { accent: '#3d8bff' },
      slides: [
        { id: 'a', effect: 'bullets', duration: 6, props: { title: '三点', h1: '一', d1: 'x', h2: '二', d2: '', h3: '', d3: '' } },
        { id: 'b', effect: 'timeline', duration: 6, props: { title: '历程', date1: '2020', text1: '起步', date2: '2022', text2: '', date3: '2024', text3: '扩张', date4: '', text4: '' } },
        { id: 'c', effect: 'team', duration: 6, props: { title: '团队', name1: '甲', role1: 'CEO', photo1: '', name2: '乙', role2: 'CTO', photo2: '', name3: '', role3: '', photo3: '' } },
        { id: 'd', effect: 'chart', duration: 6, props: { title: '营收', chartType: 'line', labels: '一月，二月、三月', values: '10, 20.5 abc', unit: '万' } },
      ],
    };
    const doc = parseProject(JSON.stringify(v4));
    expect(doc.slides[0].props.items).toEqual([{ head: '一', desc: 'x' }, { head: '二', desc: '' }]);
    expect(doc.slides[1].props.milestones).toEqual([
      { date: '2020', text: '起步' }, { date: '2022', text: '' }, { date: '2024', text: '扩张' },
    ]);
    expect(doc.slides[2].props.members).toEqual([{ photo: '', name: '甲', role: 'CEO' }, { photo: '', name: '乙', role: 'CTO' }]);
    expect(doc.slides[3].props).toMatchObject({
      chartType: 'line', unit: '万', data: [{ label: '一月', value: 10 }, { label: '二月', value: 20.5 }, { label: '三月', value: 0 }],
    });
    expect(doc.slides[0].props.h1).toBeUndefined();
  });
});

describe('折行', () => {
  // 每个字宽 1，方便算
  const measure = (s: string) => Array.from(s).length;

  it('放得下就不折', () => {
    expect(breakLines('一二三', 5, 2, measure)).toEqual(['一二三']);
  });

  it('尽量等宽，优先在标点后断开，标点不放行首', () => {
    expect(breakLines('好的产品，是让人忘记它的存在。', 9, 2, measure)).toEqual(['好的产品，', '是让人忘记它的存在。']);
    const lines = breakLines('一二三四五六七八，九十', 6, 2, measure);
    for (const l of lines) expect(/^[，。]/.test(l)).toBe(false);
  });

  it('不拆英文单词和数字', () => {
    const lines = breakLines('续航 2026 小时 Battery', 8, 3, measure);
    expect(lines.join('|')).not.toMatch(/\d\|\d|[a-z]\|[a-z]/i);
  });

  it('用户自己换的行照用，即使一行放得下；超出行数的并进最后一行', () => {
    expect(breakLines('让声音\n有了形状', 20, 2, measure)).toEqual(['让声音', '有了形状']);
    expect(breakLines('一\n二\n三', 20, 2, measure)).toEqual(['一', '二 三']);
    expect(breakLines('一\n\n二', 20, 1, measure)).toEqual(['一 二']);
  });
});
