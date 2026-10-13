import { describe, expect, it } from 'vitest';
import { parseProject, serializeProject } from '../src/core/io/projectFile';
import { samplePresentation } from '../src/core/io/samples';
import { SCHEMA_VERSION } from '../src/core/model/types';

describe('工程文件', () => {
  it('保存后再读回，内容不变', () => {
    const doc = samplePresentation();
    expect(parseProject(serializeProject(doc))).toEqual(doc);
  });

  it('能打开 v1 版本（首版）保存的文件并升级', () => {
    const v1 = {
      title: '旧文件', accent: '#ff5a36',
      scenes: [{ id: 'a', type: 'number', duration: 5, props: { value: 99, unit: '%' } }],
    };
    const doc = parseProject(JSON.stringify(v1));
    expect(doc.schemaVersion).toBe(SCHEMA_VERSION);
    expect(doc.theme.accent).toBe('#ff5a36');
    expect(doc.slides[0]).toMatchObject({ id: 'a', effect: 'number', duration: 5 });
    expect(doc.slides[0].props.value).toBe(99);
    expect(doc.slides[0].props.caption).toBeDefined(); // 缺的字段补默认值
  });

  it('修复坏数据：重复 ID、时长越界、非法颜色', () => {
    const doc = samplePresentation();
    const bad = { ...doc, theme: { accent: 'red' }, slides: [{ ...doc.slides[0], duration: 999 }, { ...doc.slides[1], id: doc.slides[0].id }] };
    const fixed = parseProject(JSON.stringify(bad));
    expect(fixed.theme.accent).toBe('#3d8bff');
    expect(fixed.slides[0].duration).toBe(60);
    expect(fixed.slides[1].id).not.toBe(fixed.slides[0].id);
  });

  it('拒绝不认识的效果和来自未来版本的文件', () => {
    const doc = samplePresentation();
    expect(() => parseProject(JSON.stringify({ ...doc, slides: [{ ...doc.slides[0], effect: 'nope' }] }))).toThrow();
    expect(() => parseProject(JSON.stringify({ ...doc, schemaVersion: 99 }))).toThrow();
    expect(() => parseProject('不是 JSON')).toThrow();
  });
});
