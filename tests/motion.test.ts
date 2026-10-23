import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { EASINGS, ENTER_PRESETS, normalizeMotion, normalizeMotions, normalizePace, resolveMotion } from '../src/core/motion';
import { EASING_FUNCTIONS, IDENTITY_STATE, PRESETS, fullState } from '../src/engine/motion/presets';
import { applyEnterMotion } from '../src/engine/motion/apply';
import { ElementSlots, ENTRANCE_DONE } from '../src/engine/elements';
import { EditorStore } from '../src/core/store/EditorStore';
import { samplePresentation } from '../src/core/io/samples';
import { parseProject, serializeProject } from '../src/core/io/projectFile';
import { changeSlideEffect, duplicateSlide, setElementMotion, setPace } from '../src/core/commands';

describe('入场动画目录与实现', () => {
  it('目录里的每个预设和曲线都有实现，反之亦然', () => {
    expect(Object.keys(PRESETS).sort()).toEqual(ENTER_PRESETS.map((p) => p.id).sort());
    expect(Object.keys(EASING_FUNCTIONS).sort()).toEqual(EASINGS.map((e) => e.id).sort());
    expect(ENTER_PRESETS).toHaveLength(15);
    for (const p of ENTER_PRESETS) {
      expect(EASING_FUNCTIONS[p.easing]).toBeDefined();
      expect(!!PRESETS[p.id].perUnit).toBe(!!p.perUnit);
    }
  });

  it('每个预设在进度 1 时回到最终状态', () => {
    for (const [id, p] of Object.entries(PRESETS)) {
      const s = fullState(p.state(1, { index: 3, count: 8 }));
      for (const k of Object.keys(IDENTITY_STATE) as (keyof typeof IDENTITY_STATE)[]) {
        expect(s[k], `${id}.${k}`).toBeCloseTo(IDENTITY_STATE[k]);
      }
    }
  });

  it('每条曲线从 0 开始、到 1 结束', () => {
    for (const [id, f] of Object.entries(EASING_FUNCTIONS)) {
      expect(f(0), id).toBeCloseTo(0);
      expect(f(1), id).toBeCloseTo(1);
    }
  });
});

describe('入场动画数据', () => {
  it('缺省字段：曲线取预设推荐，延迟取元素自带入场时间', () => {
    expect(resolveMotion({ preset: 'pop' }, 1.3)).toEqual({ preset: 'pop', easing: 'bouncy', delay: 1.3, duration: 0.8 });
  });

  it('规范化：不认识的预设整条丢掉，范围夹紧，非法曲线丢掉', () => {
    expect(normalizeMotion({ preset: '乱写' })).toBeUndefined();
    expect(normalizeMotion({ preset: 'fade', easing: 'x', delay: -1, duration: 99 })).toEqual({ preset: 'fade', delay: 0, duration: 5 });
    expect(normalizeMotions({ title: { preset: 'fade' }, ghost: { preset: 'fade' } }, ['title'])).toEqual({ title: { preset: 'fade' } });
  });

  it('节奏：原速不存，范围夹紧', () => {
    expect(normalizePace(1)).toBeUndefined();
    expect(normalizePace(9)).toBe(1.6);
    expect(normalizePace('快')).toBeUndefined();
  });
});

describe('入场动画命令', () => {
  const fresh = () => new EditorStore(samplePresentation());
  const first = (s: EditorStore) => s.getState().doc.slides[0];

  it('设置、修改、恢复原版', () => {
    const s = fresh();
    const id = first(s).id;
    s.dispatch(setElementMotion(id, 'title', { preset: 'typewriter', easing: 'crisp' }));
    s.dispatch(setElementMotion(id, 'title', { duration: 2 }));
    expect(first(s).motions).toEqual({ title: { preset: 'typewriter', easing: 'crisp', duration: 2 } });
    s.dispatch(setElementMotion(id, 'title', null));
    expect('motions' in first(s)).toBe(false);
  });

  it('换效果丢掉入场动画，复制页面独立复制', () => {
    const s = fresh();
    const id = first(s).id;
    s.dispatch(setElementMotion(id, 'title', { preset: 'pop' }));
    s.dispatch(duplicateSlide(id));
    const [a, b] = s.getState().doc.slides;
    expect(b.motions).toEqual(a.motions);
    expect(b.motions).not.toBe(a.motions);
    s.dispatch(changeSlideEffect(id, 'number'));
    expect(first(s).motions).toBeUndefined();
  });

  it('节奏可以撤销，并随工程文件保存', () => {
    const s = fresh();
    s.dispatch(setPace(1.3));
    s.dispatch(setElementMotion(first(s).id, 'subtitle', { preset: 'rise', delay: 2 }));
    const doc = s.getState().doc;
    expect(doc.theme.pace).toBe(1.3);
    expect(parseProject(serializeProject(doc))).toEqual(doc);
    s.undo();
    s.undo();
    expect(s.getState().doc.theme.pace).toBeUndefined();
  });
});

describe('引擎：叠加入场动画', () => {
  const textLike = () => {
    const group = new THREE.Group();
    const mats = [0, 1, 2].map(() => new THREE.MeshBasicMaterial({ transparent: true }));
    const chars = mats.map((m, i) => { const c = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), m); c.position.x = i; group.add(c); return c; });
    group.userData.motionUnits = chars;
    return { group, mats, chars };
  };

  it('画完还原：不论叠加多少帧，效果的状态都不被污染', () => {
    const { group, mats } = textLike();
    for (let i = 0; i < 5; i++) {
      const restore = applyEnterMotion(group, resolveMotion({ preset: 'zoom-in', delay: 0, duration: 1 }), 0.3);
      expect(mats[0].opacity).toBeLessThan(1);
      expect(group.scale.x).toBeLessThan(1);
      restore();
    }
    expect(mats[0].opacity).toBe(1);
    expect(group.scale.x).toBe(1);
  });

  it('逐字预设：前面的字先出现', () => {
    const { group, mats, chars } = textLike();
    const restore = applyEnterMotion(group, resolveMotion({ preset: 'typewriter', delay: 0, duration: 3 }), 1.5);
    expect(mats.map((m) => m.opacity)).toEqual([1, 1, 0]);
    restore();
    expect(chars[2].material).toBe(mats[2]);
    expect(mats[2].opacity).toBe(1);
  });

  it('换了入场动画的元素，效果自带的入场直接完成', () => {
    const slots = new ElementSlots([{ key: 'title', label: '标题', enterAt: 0.4 }]);
    slots.create('title');
    expect(slots.entranceTime('title', 0.5)).toBe(0.5);
    slots.setMotions({ title: { preset: 'fade' } });
    expect(slots.entranceTime('title', 0.5)).toBe(ENTRANCE_DONE);
  });
});
