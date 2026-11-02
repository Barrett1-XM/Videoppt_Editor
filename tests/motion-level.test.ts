import { describe, expect, it } from 'vitest';
import { EditorStore } from '../src/core/store/EditorStore';
import { samplePresentation } from '../src/core/io/samples';
import { setMotionLevel } from '../src/core/commands';
import {
  MOTION_LEVELS, STATIC_TRANSITION_DURATION, levelOverridesTransition, motionAmplitude, normalizeMotionLevel, transitionForLevel,
} from '../src/core/motion';
import { planSlideFrame } from '../src/core/timeline';
import { normalizePresentation } from '../src/core/model/validate';
import type { Presentation } from '../src/core/model/types';

describe('动效强度：数据规则', () => {
  it('四档；标准是缺省，不写进文档', () => {
    expect(MOTION_LEVELS.map((l) => l.id)).toEqual(['static', 'subtle', 'standard', 'strong']);
    expect(normalizeMotionLevel('standard')).toBeUndefined();
    expect(normalizeMotionLevel('static')).toBe('static');
    expect(normalizeMotionLevel('wild')).toBeUndefined();
  });

  it('幅度：静态不动，克制减半，强烈加大', () => {
    expect(motionAmplitude('static')).toBe(0);
    expect(motionAmplitude('subtle')).toBe(0.5);
    expect(motionAmplitude(undefined)).toBe(1);
    expect(motionAmplitude('strong')).toBeGreaterThan(1);
  });

  it('命令：换档、换回标准时去掉字段；打开文件时校验', () => {
    const s = new EditorStore(samplePresentation());
    s.dispatch(setMotionLevel('subtle'));
    expect(s.getState().doc.theme.motion).toBe('subtle');
    s.dispatch(setMotionLevel('standard'));
    expect(s.getState().doc.theme).not.toHaveProperty('motion');
    const raw = samplePresentation();
    expect(normalizePresentation({ ...raw, theme: { ...raw.theme, motion: 'static' } }).theme.motion).toBe('static');
    expect(normalizePresentation({ ...raw, theme: { ...raw.theme, motion: 'x' as never } }).theme).not.toHaveProperty('motion');
  });
});

describe('动效强度：转场', () => {
  it('静态：一律短叠化，黑场仍是黑场但变短', () => {
    expect(transitionForLevel({ preset: 'whip', duration: 1.2 }, 'static')).toEqual({ preset: 'crossfade', duration: STATIC_TRANSITION_DURATION });
    expect(transitionForLevel(undefined, 'static')).toEqual({ preset: 'black', duration: STATIC_TRANSITION_DURATION });
    expect(transitionForLevel({ preset: 'crossfade', duration: 0.3 }, 'static')).toEqual({ preset: 'crossfade', duration: 0.3 });
  });

  it('克制：张扬的转场换成叠化，时长保留；其余不变', () => {
    expect(transitionForLevel({ preset: 'zoom', duration: 0.9 }, 'subtle')).toEqual({ preset: 'crossfade', duration: 0.9 });
    expect(transitionForLevel({ preset: 'blur' }, 'subtle')).toEqual({ preset: 'blur' });
    expect(transitionForLevel(undefined, 'subtle')).toBeUndefined();
  });

  it('标准、强烈：原样；只在真的换掉时提示', () => {
    const spec = { preset: 'leak' };
    expect(transitionForLevel(spec, 'strong')).toBe(spec);
    expect(levelOverridesTransition(spec, 'standard')).toBe(false);
    expect(levelOverridesTransition(spec, 'subtle')).toBe(true);
    expect(levelOverridesTransition({ preset: 'crossfade' }, 'subtle')).toBe(false);
  });

  it('画面计划按动效强度用转场：静态时第二页开头是短叠化', () => {
    const doc = samplePresentation();
    doc.slides[1] = { ...doc.slides[1], transition: { preset: 'whip', duration: 1 } };
    const at = (d: Presentation, t: number) => planSlideFrame(d, 1, t);
    expect(at(doc, 0.2).transition?.preset).toBe('whip');
    const still = { ...doc, theme: { ...doc.theme, motion: 'static' as const } };
    expect(at(still, 0.2).transition?.preset).toBe('crossfade');
    expect(at(still, STATIC_TRANSITION_DURATION + 0.01).transition).toBeUndefined();
  });
});
