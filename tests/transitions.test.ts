import { describe, expect, it } from 'vitest';
import { TRANSITIONS, normalizeTransition, resolveTransition } from '../src/core/transitions';
import { TRANSITION_MODES } from '../src/engine/transitions/compositor';
import { FADE, fadeAt, planManualTransition, planSlideFrame } from '../src/core/timeline';
import { setSlideTransition } from '../src/core/commands';
import { EditorStore } from '../src/core/store/EditorStore';
import { samplePresentation } from '../src/core/io/samples';
import type { Presentation } from '../src/core/model/types';

const withTransition = (doc: Presentation, i: number, preset: string, duration?: number): Presentation => ({
  ...doc,
  slides: doc.slides.map((s, j) => (j === i ? { ...s, transition: { preset, duration } } : s)),
});

describe('转场目录', () => {
  it('目录里的每个转场都有着色器实现，反之亦然', () => {
    expect(Object.keys(TRANSITION_MODES).sort()).toEqual(TRANSITIONS.map((t) => t.id).sort());
  });
  it('没有设置时是黑场；规范化限制时长', () => {
    expect(resolveTransition(undefined)).toEqual({ preset: 'black', duration: 0.5 });
    expect(normalizeTransition({ preset: 'zoom', duration: 99 })).toEqual({ preset: 'zoom', duration: 2.5 });
    expect(normalizeTransition({ preset: 'nope' })).toBeUndefined();
  });
});

describe('画面计划', () => {
  const doc = samplePresentation();

  it('默认（黑场）和以前完全一样：每页单独淡入淡出，没有交叠', () => {
    for (let i = 0; i < doc.slides.length; i++) {
      const d = doc.slides[i].duration;
      for (const t of [0, 0.2, 1, d - 0.3, d]) {
        const plan = planSlideFrame(doc, i, t);
        expect(plan.from).toBeUndefined();
        expect(plan.main.fade).toBeCloseTo(fadeAt(t, d));
        expect(plan.main.t).toBe(t);
      }
    }
  });

  it('其他转场：开头和上一页交叠，上一页接着自己的结尾继续播', () => {
    const d = withTransition(doc, 2, 'crossfade', 1);
    const plan = planSlideFrame(d, 2, 0.25);
    expect(plan.transition).toEqual({ preset: 'crossfade', progress: 0.25 });
    expect(plan.from?.slide.id).toBe(d.slides[1].id);
    expect(plan.from?.t).toBe(d.slides[1].duration + 0.25);
    expect(plan.main.fade).toBe(1); // 不再淡入
    expect(planSlideFrame(d, 2, 1).from).toBeUndefined(); // 转场结束
    // 上一页结尾不淡出，交给转场
    expect(planSlideFrame(d, 1, d.slides[1].duration - 0.01).main.fade).toBe(1);
  });

  it('第一页的转场没有上一页可接，只做淡入', () => {
    const plan = planSlideFrame(withTransition(doc, 0, 'zoom'), 0, 0.1);
    expect(plan.from).toBeUndefined();
    expect(plan.main.fade).toBeCloseTo(0.1 / FADE);
  });

  it('放映翻页：黑场总时长加倍，下一页在亮起时才开始播', () => {
    const [a, b] = doc.slides;
    const black = planManualTransition(a, 5, b, 0.6, undefined)!;
    expect(black.transition?.progress).toBeCloseTo(0.6);
    expect(black.main.t).toBeCloseTo(0.1);
    expect(black.from?.t).toBeCloseTo(5.6);
    expect(planManualTransition(a, 5, b, 1, undefined)).toBeNull();
    const whip = planManualTransition(a, 5, b, 0.25, { preset: 'whip' })!;
    expect(whip.main.t).toBe(0.25);
  });

  it('设置转场可撤销，传 undefined 恢复默认', () => {
    const store = new EditorStore(samplePresentation());
    const id = store.getState().doc.slides[1].id;
    store.dispatch(setSlideTransition(id, { preset: 'leak', duration: 1.2 }));
    expect(store.getState().doc.slides[1].transition).toEqual({ preset: 'leak', duration: 1.2 });
    store.dispatch(setSlideTransition(id, undefined));
    expect('transition' in store.getState().doc.slides[1]).toBe(false);
    store.undo();
    expect(store.getState().doc.slides[1].transition).toBeUndefined();
  });
});
