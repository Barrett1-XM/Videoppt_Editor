import { describe, expect, it } from 'vitest';
import { OUTLINE_EXAMPLE, presentationFromOutline } from '../src/core/io/outline';

describe('大纲导入', () => {
  it('示例大纲生成 6 种效果各一页', () => {
    const doc = presentationFromOutline(OUTLINE_EXAMPLE, '#3d8bff');
    expect(doc.slides.map((s) => s.effect)).toEqual(['title', 'reveal', 'number', 'bullets', 'compare', 'outro']);
    expect(doc.slides[0].props).toMatchObject({ title: 'NOVA X1 发布会', subtitle: '2026 秋季发布会' });
    expect(doc.slides[2].props).toMatchObject({ value: 48, unit: '小时' });
    expect(doc.slides[4].props).toMatchObject({ leftLabel: '上一代', leftValue: 40, rightLabel: 'NOVA X1', rightValue: 100, unit: '分' });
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
