import { describe, expect, it } from 'vitest';
import { EditorStore } from '../src/core/store/EditorStore';
import { samplePresentation } from '../src/core/io/samples';
import { setSlideNotes } from '../src/core/commands';
import { NOTES_MAX, normalizeNotes } from '../src/core/model/notes';
import { normalizePresentation } from '../src/core/model/validate';

describe('演讲备注', () => {
  it('换行统一、太长截掉、只有空白等于没有', () => {
    expect(normalizeNotes('第一句\r\n第二句\r第三句')).toBe('第一句\n第二句\n第三句');
    expect(normalizeNotes('  \n ')).toBeUndefined();
    expect(normalizeNotes(42)).toBeUndefined();
    expect(normalizeNotes('字'.repeat(NOTES_MAX + 10))!.length).toBe(NOTES_MAX);
  });

  it('连续打字合并成一步撤销；清空就去掉字段', () => {
    const s = new EditorStore(samplePresentation());
    const id = s.getState().doc.slides[0].id;
    for (const t of ['开', '开场', '开场白']) s.dispatch(setSlideNotes(id, t));
    s.sealHistory();
    expect(s.getState().doc.slides[0].notes).toBe('开场白');
    s.undo();
    expect(s.getState().doc.slides[0]).not.toHaveProperty('notes');
    s.redo();
    s.dispatch(setSlideNotes(id, ''));
    expect(s.getState().doc.slides[0]).not.toHaveProperty('notes');
  });

  it('打开文件时备注一起校验', () => {
    const doc = samplePresentation();
    doc.slides[0] = { ...doc.slides[0], notes: '讲稿' };
    (doc.slides[1] as unknown as Record<string, unknown>).notes = ['不是文字'];
    const out = normalizePresentation(doc);
    expect(out.slides[0].notes).toBe('讲稿');
    expect(out.slides[1]).not.toHaveProperty('notes');
  });
});
