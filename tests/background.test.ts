import { describe, expect, it } from 'vitest';
import { EditorStore } from '../src/core/store/EditorStore';
import { samplePresentation } from '../src/core/io/samples';
import { setSlideBackground } from '../src/core/commands';
import { normalizePresentation } from '../src/core/model/validate';
import { BACKGROUND_DIM_MAX, gradientVector, normalizeBackground } from '../src/core/background';

const fresh = () => new EditorStore(samplePresentation());

describe('页面背景：数据规则', () => {
  it('三种背景都能存；缺东西、不认识的整个丢掉（显示风格背景）', () => {
    expect(normalizeBackground({ kind: 'color', color: 'accent' })).toEqual({ kind: 'color', color: 'accent' });
    expect(normalizeBackground({ kind: 'gradient', from: '#000000', to: 'accent', angle: 90 })).toEqual({ kind: 'gradient', from: '#000000', to: 'accent', angle: 90 });
    expect(normalizeBackground({ kind: 'image', src: 'data:x', dim: 0.4 })).toEqual({ kind: 'image', src: 'data:x', dim: 0.4 });
    expect(normalizeBackground({ kind: 'color', color: 'red' })).toBeUndefined();
    expect(normalizeBackground({ kind: 'gradient', from: '#000000' })).toBeUndefined();
    expect(normalizeBackground({ kind: 'image', src: '' })).toBeUndefined();
    expect(normalizeBackground({ kind: 'video' })).toBeUndefined();
    expect(normalizeBackground(null)).toBeUndefined();
  });

  it('数值夹进范围，缺省值不存；只记"关掉装饰"', () => {
    expect(normalizeBackground({ kind: 'image', src: 'x', dim: 5, blur: -1, decor: true })).toEqual({ kind: 'image', src: 'x', dim: BACKGROUND_DIM_MAX });
    expect(normalizeBackground({ kind: 'gradient', from: 'accent', to: 'accent', angle: 360 })).toEqual({ kind: 'gradient', from: 'accent', to: 'accent' });
    expect(normalizeBackground({ kind: 'gradient', from: 'accent', to: 'accent', angle: -90 })!).toMatchObject({ angle: 270 });
    expect(normalizeBackground({ kind: 'color', color: '#ffffff', decor: false })).toEqual({ kind: 'color', color: '#ffffff', decor: false });
  });

  it('渐变方向：0° 从上到下，90° 从左到右', () => {
    const [x0, y0] = gradientVector(0);
    expect(x0).toBeCloseTo(0, 9);
    expect(y0).toBeCloseTo(1, 9);
    const [x1, y1] = gradientVector(90);
    expect(x1).toBeCloseTo(1, 9);
    expect(y1).toBeCloseTo(0, 9);
  });

  it('打开文件时背景一起校验', () => {
    const doc = samplePresentation();
    doc.slides[0] = { ...doc.slides[0], background: { kind: 'color', color: '#123456' } };
    (doc.slides[1] as unknown as Record<string, unknown>).background = { kind: 'color', color: 42 };
    const out = normalizePresentation(doc);
    expect(out.slides[0].background).toEqual({ kind: 'color', color: '#123456' });
    expect(out.slides[1]).not.toHaveProperty('background');
  });
});

describe('页面背景：命令', () => {
  it('设置、恢复风格背景，都可以撤销', () => {
    const s = fresh();
    const id = s.getState().doc.slides[0].id;
    s.dispatch(setSlideBackground([id], { kind: 'color', color: 'accent' }));
    expect(s.getState().doc.slides[0].background).toEqual({ kind: 'color', color: 'accent' });
    s.dispatch(setSlideBackground([id], undefined));
    expect(s.getState().doc.slides[0]).not.toHaveProperty('background');
    s.undo();
    expect(s.getState().doc.slides[0].background).toEqual({ kind: 'color', color: 'accent' });
  });

  it('拖滑块的连续修改合并成一步撤销；应用到全部页面也是一步', () => {
    const s = fresh();
    const ids = s.getState().doc.slides.map((x) => x.id);
    s.dispatch(setSlideBackground([ids[0]], { kind: 'image', src: 'x' }));
    s.sealHistory();
    for (const dim of [0.1, 0.2, 0.3]) s.dispatch(setSlideBackground([ids[0]], { kind: 'image', src: 'x', dim }, 'dim'));
    s.sealHistory();
    s.undo();
    expect(s.getState().doc.slides[0].background).toEqual({ kind: 'image', src: 'x' });
    s.dispatch(setSlideBackground(ids, { kind: 'color', color: '#000000' }));
    expect(s.getState().doc.slides.every((x) => x.background?.kind === 'color')).toBe(true);
    s.undo();
    expect(s.getState().doc.slides.slice(1).every((x) => !x.background)).toBe(true);
  });
});
