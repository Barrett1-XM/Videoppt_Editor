import { describe, expect, it } from 'vitest';
import { EditorStore } from '../src/core/store/EditorStore';
import { samplePresentation } from '../src/core/io/samples';
import { setFooter, setFooterHidden } from '../src/core/commands';
import { FOOTER_TEXT_MAX, deckChrome, normalizeFooter, slideChrome } from '../src/core/footer';
import { normalizePresentation } from '../src/core/model/validate';
import type { Presentation } from '../src/core/model/types';

const LOGO = 'data:image/png;base64,x';

function deck(footer: Presentation['footer']): Presentation {
  const doc = samplePresentation();
  return { ...doc, footer };
}

describe('页码和页脚：数据规则', () => {
  it('什么都不显示时整个去掉；只认识的字段留下', () => {
    expect(normalizeFooter(undefined)).toBeUndefined();
    expect(normalizeFooter({})).toBeUndefined();
    expect(normalizeFooter({ onCover: true, total: true })).toBeUndefined();
    expect(normalizeFooter({ number: true, total: true, onCover: true, extra: 1 })).toEqual({ number: true, total: true, onCover: true });
  });

  it('总页数只跟着页码；Logo 位置只跟着 Logo，缺省右上角不存', () => {
    expect(normalizeFooter({ text: '星火', total: true })).toEqual({ text: '星火' });
    expect(normalizeFooter({ text: '星火', logoAt: 'top-left' })).toEqual({ text: '星火' });
    expect(normalizeFooter({ logo: LOGO, logoAt: 'top-right' })).toEqual({ logo: LOGO });
    expect(normalizeFooter({ logo: LOGO, logoAt: 'top-left' })).toEqual({ logo: LOGO, logoAt: 'top-left' });
    expect(normalizeFooter({ logo: LOGO, logoAt: 'bottom-left' })).toEqual({ logo: LOGO });
  });

  it('页脚文字压成一行、去掉首尾空白、太长截掉', () => {
    expect(normalizeFooter({ text: '  星火科技\n· 2026  ' })!.text).toBe('星火科技 · 2026');
    expect(normalizeFooter({ text: '   ' })).toBeUndefined();
    expect(Array.from(normalizeFooter({ text: '字'.repeat(FOOTER_TEXT_MAX + 5) })!.text!).length).toBe(FOOTER_TEXT_MAX);
  });
});

describe('页码和页脚：每页显示什么', () => {
  it('封面缺省不显示，其余页按位置编号', () => {
    const doc = deck({ number: true, text: '星火' });
    expect(slideChrome(doc, 0)).toBeUndefined();
    expect(slideChrome(doc, 1)).toEqual({ number: '2', text: '星火', logoAt: 'top-right' });
  });

  it('带总页数；封面也显示时第一页是 1', () => {
    const doc = deck({ number: true, total: true, onCover: true });
    const n = doc.slides.length;
    expect(slideChrome(doc, 0)).toEqual({ number: `1 / ${n}`, logoAt: 'top-right' });
    expect(slideChrome(doc, n - 1)!.number).toBe(`${n} / ${n}`);
  });

  it('单独关掉的页不显示，但页码照常往后数', () => {
    const doc = deck({ number: true });
    doc.slides[1] = { ...doc.slides[1], hideFooter: true };
    const chrome = deckChrome(doc);
    expect(chrome(doc.slides[1].id)).toBeUndefined();
    expect(chrome(doc.slides[2].id)!.number).toBe('3');
  });

  it('没有设置时什么都不显示', () => {
    const doc = deck(undefined);
    expect(doc.slides.every((s) => deckChrome(doc)(s.id) === undefined)).toBe(true);
  });
});

describe('页码和页脚：命令', () => {
  it('输入页脚文字合并成一步撤销；全关掉就去掉字段', () => {
    const s = new EditorStore(samplePresentation());
    for (const text of ['星', '星火', '星火科技']) s.dispatch(setFooter({ number: true, text }));
    s.sealHistory();
    expect(s.getState().doc.footer).toEqual({ number: true, text: '星火科技' });
    s.undo();
    expect(s.getState().doc).not.toHaveProperty('footer');
    s.redo();
    s.dispatch(setFooter({ number: undefined, text: '' }));
    expect(s.getState().doc).not.toHaveProperty('footer');
  });

  it('某几页关掉、再打开；没变化不进撤销历史', () => {
    const s = new EditorStore(samplePresentation());
    const ids = s.getState().doc.slides.slice(1, 3).map((x) => x.id);
    s.dispatch(setFooterHidden(ids, true));
    expect(s.getState().doc.slides.slice(1, 3).every((x) => x.hideFooter === true)).toBe(true);
    const before = s.getState().doc;
    s.dispatch(setFooterHidden(ids, true));
    expect(s.getState().doc).toBe(before);
    s.dispatch(setFooterHidden(ids, false));
    expect(s.getState().doc.slides[1]).not.toHaveProperty('hideFooter');
  });

  it('打开文件时一起校验', () => {
    const raw = { ...samplePresentation(), footer: { number: true, text: ' 星火 ', logoAt: 'top-left' } } as Presentation;
    raw.slides[2] = { ...raw.slides[2], hideFooter: 'yes' as unknown as true };
    raw.slides[3] = { ...raw.slides[3], hideFooter: true };
    const doc = normalizePresentation(raw);
    expect(doc.footer).toEqual({ number: true, text: '星火' });
    expect(doc.slides[2]).not.toHaveProperty('hideFooter');
    expect(doc.slides[3].hideFooter).toBe(true);
  });
});
