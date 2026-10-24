import { describe, expect, it } from 'vitest';
import { BACKDROPS, DEFAULT_LOOK, LOOKS, findLook, resolveLook } from '../src/core/looks';
import { FONTS, findFont, fontStack, nearestWeight } from '../src/core/fonts';
import { normalizePresentation } from '../src/core/model/validate';
import { parseProject } from '../src/core/io/projectFile';
import { samplePresentation } from '../src/core/io/samples';
import { setFont, setLook, switchTemplate } from '../src/core/commands';
import { EditorStore } from '../src/core/store/EditorStore';
import { SCHEMA_VERSION } from '../src/core/model/types';
import { TemplateCatalog } from '../src/core/templates';

const COLOR = /^(#[0-9a-f]{6}|rgba\(\d+,\d+,\d+,(0|1|0?\.\d+)\)|accent)$/i;

describe('画面风格目录', () => {
  it('id 不重复，字体存在，颜色、背景装饰、字重都合法', () => {
    expect(new Set(LOOKS.map((l) => l.id)).size).toBe(LOOKS.length);
    expect(findLook(DEFAULT_LOOK)).toBeDefined();
    for (const l of LOOKS) {
      expect(findFont(l.fonts.heading), l.id).toBeDefined();
      expect(findFont(l.fonts.body), l.id).toBeDefined();
      expect(BACKDROPS, l.id).toContain(l.backdrop);
      const colors = [l.background.top, l.background.bottom, l.background.glow ?? 'accent', ...l.text.heading, l.text.body, l.text.muted, l.surface.fill, l.surface.border];
      for (const c of colors) expect(c, `${l.id}: ${c}`).toMatch(COLOR);
      // 浅色风格不能有后期辉光（白底会整片发光）
      if (l.tone === 'light') expect(l.bloom, l.id).toBe(0);
    }
  });

  it('深色和浅色都有，而且每种背景装饰都有风格在用', () => {
    expect(LOOKS.some((l) => l.tone === 'dark')).toBe(true);
    expect(LOOKS.some((l) => l.tone === 'light')).toBe(true);
    for (const b of BACKDROPS.filter((b) => b !== 'none')) expect(LOOKS.some((l) => l.backdrop === b), b).toBe(true);
  });

  it('解析：缺省为暗夜辉光；自选字体只换标题字体；不认识的字体忽略', () => {
    expect(resolveLook({}).id).toBe(DEFAULT_LOOK);
    expect(resolveLook({ look: 'nope' }).id).toBe(DEFAULT_LOOK);
    const ink = resolveLook({ look: 'ink', font: 'zcool-kuaile' });
    expect(ink.fonts.heading).toBe('zcool-kuaile');
    expect(ink.fonts.body).toBe(findLook('ink')!.fonts.body);
    expect(resolveLook({ look: 'ink', font: 'nope' })).toBe(findLook('ink'));
  });
});

describe('字体目录', () => {
  it('id 不重复；网络字体都有来源；字重取最接近的', () => {
    expect(new Set(FONTS.map((f) => f.id)).size).toBe(FONTS.length);
    for (const f of FONTS) if (f.family) expect(f.source, f.id).toBeTruthy();
    const brush = findFont('mashanzheng')!;
    expect(nearestWeight(brush, 900)).toBe(400);
    expect(nearestWeight(findFont('noto-sans')!, 800)).toBe(700);
    expect(fontStack(findFont('noto-serif')!)).toMatch(/^"Noto Serif SC",.*serif$/);
  });
});

describe('文档里的风格和字体', () => {
  it('校验：认识的保留，不认识的去掉', () => {
    const doc = { ...samplePresentation(), theme: { accent: '#ff0000', look: 'gala', font: 'longcang' } };
    expect(normalizePresentation(doc).theme).toEqual({ accent: '#ff0000', look: 'gala', font: 'longcang' });
    const bad = { ...samplePresentation(), theme: { accent: '#ff0000', look: 'x', font: 'y' } };
    expect(normalizePresentation(bad).theme).toEqual({ accent: '#ff0000' });
  });

  it('v3 文件（画面风格之前）能打开，显示为默认风格', () => {
    const v3 = { ...samplePresentation(), schemaVersion: 3 };
    const doc = parseProject(JSON.stringify(v3));
    expect(doc.schemaVersion).toBe(SCHEMA_VERSION);
    expect(doc.theme.look).toBeUndefined();
  });

  it('换风格、换字体可以撤销；换风格保留自选字体；换模板换掉两者', () => {
    const store = new EditorStore(samplePresentation());
    store.dispatch(setLook('editorial'));
    store.dispatch(setFont('zhimangxing'));
    store.dispatch(setLook('pop'));
    expect(store.getState().doc.theme).toMatchObject({ look: 'pop', font: 'zhimangxing' });
    store.dispatch(setFont(undefined));
    expect(store.getState().doc.theme.font).toBeUndefined();
    store.undo();
    expect(store.getState().doc.theme.font).toBe('zhimangxing');
    store.dispatch(switchTemplate('review-spring'));
    expect(store.getState().doc.theme).toEqual(TemplateCatalog.get('review-spring')!.theme);
    // 不认识的风格不做任何修改
    const before = store.getState().doc;
    store.dispatch(setLook('nope'));
    expect(store.getState().doc).toBe(before);
  });
});
