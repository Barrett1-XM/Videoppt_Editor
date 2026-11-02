import { describe, expect, it } from 'vitest';
import { ASPECTS, DESIGN_ASPECT, cssAspect, deckAspect, framePixels, normalizeAspect, stageFrame } from '../src/core/layout/aspect';
import { STAGE } from '../src/core/layout/stage';
import { createPresentation, createSlide } from '../src/core/model/factory';
import { normalizePresentation } from '../src/core/model/validate';
import { setAspect } from '../src/core/commands';
import { EditorStore } from '../src/core/store/EditorStore';
import { fitFov } from '../src/engine/camera/fit';

const tan = (deg: number) => Math.tan((deg * Math.PI) / 360);

describe('画面比例', () => {
  it('16:9 是缺省值，不写进文档；不认识的比例丢掉', () => {
    expect(normalizeAspect('16:9')).toBeUndefined();
    expect(normalizeAspect('4:3')).toBe('4:3');
    expect(normalizeAspect('9:16')).toBeUndefined();
    expect(normalizeAspect(4 / 3)).toBeUndefined();
    expect(deckAspect({})).toBeCloseTo(16 / 9);
    expect(cssAspect('32:9')).toBe('32 / 9');
    expect(ASPECTS[0].id).toBe('16:9');
  });

  it('设计区始终完整：宽的比例加宽、窄的比例加高', () => {
    expect(stageFrame(16 / 9)).toEqual({ w: STAGE.w, h: STAGE.h });
    const wide = stageFrame(32 / 9);
    expect(wide.h).toBe(STAGE.h);
    expect(wide.w).toBeCloseTo(STAGE.w * 2);
    const tall = stageFrame(4 / 3);
    expect(tall.w).toBe(STAGE.w);
    expect(tall.h).toBeCloseTo(8.4);
    for (const a of ASPECTS) {
      const f = stageFrame(a.ratio);
      expect(f.w).toBeGreaterThanOrEqual(STAGE.w - 1e-9);
      expect(f.h).toBeGreaterThanOrEqual(STAGE.h - 1e-9);
      expect(f.w / f.h).toBeCloseTo(a.ratio);
    }
  });

  it('像素尺寸：16:9 是 1920 × 1080，其他比例清晰度一样，宽高都是偶数', () => {
    expect(framePixels(16 / 9)).toEqual({ width: 1920, height: 1080 });
    expect(framePixels(16 / 9, 2 / 3)).toEqual({ width: 1280, height: 720 });
    expect(framePixels(4 / 3)).toEqual({ width: 1920, height: 1440 });
    expect(framePixels(32 / 9)).toEqual({ width: 3840, height: 1080 });
    for (const a of ASPECTS) {
      const { width, height } = framePixels(a.ratio, 0.2);
      expect(width % 2).toBe(0);
      expect(height % 2).toBe(0);
    }
  });

  it('镜头视角：宽的比例不变；窄的比例放大视角，水平看到的范围和 16:9 一样', () => {
    expect(fitFov(35, 32 / 9)).toBe(35);
    expect(fitFov(35, DESIGN_ASPECT)).toBe(35);
    for (const fov of [20, 35, 60]) {
      const f = fitFov(fov, 4 / 3);
      expect(f).toBeGreaterThan(fov);
      // 水平半视角的正切 = 竖直的 × 比例
      expect(tan(f) * (4 / 3)).toBeCloseTo(tan(fov) * DESIGN_ASPECT);
    }
  });

  it('打开文件保留比例；修改比例可以撤销', () => {
    const doc = createPresentation({ title: 't', slides: [createSlide('blank')] });
    expect(normalizePresentation({ ...doc, aspect: '21:9' }).aspect).toBe('21:9');
    expect(normalizePresentation({ ...doc, aspect: 'square' } as unknown as typeof doc).aspect).toBeUndefined();
    const store = new EditorStore(doc);
    store.dispatch(setAspect('4:3'));
    expect(store.getState().doc.aspect).toBe('4:3');
    store.dispatch(setAspect('16:9'));
    expect('aspect' in store.getState().doc).toBe(false);
    store.undo();
    expect(store.getState().doc.aspect).toBe('4:3');
  });
});
