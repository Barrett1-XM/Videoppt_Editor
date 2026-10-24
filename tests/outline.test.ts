import { describe, expect, it } from 'vitest';
import { OUTLINE_EXAMPLE, presentationFromOutline } from '../src/core/io/outline';

describe('大纲导入', () => {
  it('示例大纲生成 8 种页面各一页', () => {
    const doc = presentationFromOutline(OUTLINE_EXAMPLE, '#3d8bff');
    expect(doc.slides.map((s) => s.effect)).toEqual(['title', 'reveal', 'number', 'section', 'bullets', 'compare', 'quote', 'outro']);
    expect(doc.slides[0].props).toMatchObject({ title: 'NOVA X1 发布会', subtitle: '2026 秋季发布会' });
    expect(doc.slides[2].props).toMatchObject({ value: 48, unit: '小时' });
    expect(doc.slides[3].props).toMatchObject({ number: '01', title: '为什么是 X1', subtitle: '这一代，我们只做了三件事' });
    expect(doc.slides[4].props.items).toEqual([
      { head: '一英寸大底', desc: '进光量提升 2.3 倍' },
      { head: '自研芯片', desc: '每秒 40 万亿次运算' },
      { head: '双日续航', desc: '两天一充' },
    ]);
    expect(doc.slides[5].props).toMatchObject({ leftLabel: '上一代', leftValue: 40, rightLabel: 'NOVA X1', rightValue: 100, unit: '分' });
    expect(doc.slides[6].props).toMatchObject({ quote: '好的产品，是让人忘记它的存在。', author: '林一舟', role: '' });
  });

  it('要点最多 5 条，多出来的跳过；只有 1 条时补足到最少 2 条', () => {
    const many = presentationFromOutline('开场\n亮点\n- a\n- b\n- c\n- d\n- e\n- f\n- g\n结尾：X', '#3d8bff');
    expect(many.slides.map((s) => s.effect)).toEqual(['title', 'bullets', 'outro']);
    expect(many.slides[1].props.items).toHaveLength(5);
    const one = presentationFromOutline('开场\n- 只有一条', '#3d8bff');
    expect(one.slides[1].props.items).toHaveLength(2);
  });

  it('章节可以不写编号，按顺序自动编号', () => {
    const doc = presentationFromOutline('开场\n章节：市场机会 | 一个被忽视的赛道\n章节：我们的方案', '#3d8bff');
    expect(doc.slides[1].props).toMatchObject({ number: '01', title: '市场机会', subtitle: '一个被忽视的赛道' });
    expect(doc.slides[2].props).toMatchObject({ number: '02', title: '我们的方案' });
  });

  it('型号里的数字不会被当成数据', () => {
    const doc = presentationFromOutline('开场\n全新 X1 Pro 上市', '#3d8bff');
    expect(doc.slides[1].effect).toBe('reveal');
  });

  it('小数保留位数', () => {
    const doc = presentationFromOutline('开场\n重量 1.25 kg', '#3d8bff');
    expect(doc.slides[1].props).toMatchObject({ value: 1.25, decimals: 2 });
  });
});
