import { describe, expect, it } from 'vitest';
import { CAMERA_PRESETS, REST_CAMERA, normalizeCamera, normalizeCameraKeys, resolveCamera } from '../src/core/camera';
import { CAMERA_IMPLS, cameraPose, keyframePose } from '../src/engine/camera/presets';
import { cubicBezier } from '../src/engine/kit/easing';
import { normalizeBezier } from '../src/core/motion';
import { setSlideCamera } from '../src/core/commands';
import { EditorStore } from '../src/core/store/EditorStore';
import { samplePresentation } from '../src/core/io/samples';
import type { CameraKey } from '../src/core/model/types';

describe('镜头预设', () => {
  it('目录里的每个预设都有实现，反之亦然', () => {
    expect(Object.keys(CAMERA_IMPLS).sort()).toEqual(CAMERA_PRESETS.map((p) => p.id).sort());
    expect(CAMERA_PRESETS).toHaveLength(12);
  });

  it('除"呼吸漂移"外，运镜结束后都停在标准机位（编辑时的定格画面和布局一致）', () => {
    for (const p of CAMERA_PRESETS) {
      if (p.id === 'drift') continue;
      const pose = cameraPose(resolveCamera({ preset: p.id, intensity: 2, duration: 3 }), 3);
      pose.pos.forEach((v, i) => expect(v, `${p.id}.pos`).toBeCloseTo(REST_CAMERA.pos[i]));
      pose.target.forEach((v, i) => expect(v, `${p.id}.target`).toBeCloseTo(REST_CAMERA.target[i]));
      expect(pose.fov).toBeCloseTo(REST_CAMERA.fov);
    }
  });

  it('幅度为 0 时任何预设都不动', () => {
    for (const p of CAMERA_PRESETS) {
      const pose = cameraPose(resolveCamera({ preset: p.id, intensity: 0 }), 0.3);
      pose.pos.forEach((v, i) => expect(v, p.id).toBeCloseTo(REST_CAMERA.pos[i]));
    }
  });

  it('运动中的机位确实偏离标准机位', () => {
    const pose = cameraPose(resolveCamera({ preset: 'push-in' }), 0);
    expect(pose.pos[2]).toBeGreaterThan(REST_CAMERA.pos[2] + 1);
  });
});

describe('镜头关键帧', () => {
  const keys: CameraKey[] = [
    { t: 0, pos: [0, 0, 14], target: [0, 0, 0], fov: 35 },
    { t: 2, pos: [3, 1, 10], target: [1, 0, 0], fov: 40 },
    { t: 4, pos: [0, 0, 10], target: [0, 0, 0], fov: 35 },
  ];
  it('在关键帧处正好经过，两端保持不动', () => {
    expect(keyframePose(keys, -1).pos).toEqual([0, 0, 14]);
    expect(keyframePose(keys, 2).pos.map((v) => +v.toFixed(6))).toEqual([3, 1, 10]);
    expect(keyframePose(keys, 9).fov).toBe(35);
  });
  it('关键帧之间平滑过渡', () => {
    const mid = keyframePose(keys, 1);
    expect(mid.pos[2]).toBeLessThan(14);
    expect(mid.pos[2]).toBeGreaterThan(10);
    expect(mid.fov).toBeCloseTo(37.5);
  });
  it('有关键帧时优先按关键帧走', () => {
    expect(cameraPose(resolveCamera({ preset: 'push-in', keys }), 0).pos).toEqual([0, 0, 14]);
  });
  it('规范化：丢掉坏数据、排序、去重，不足两个时无效', () => {
    const n = normalizeCameraKeys([keys[2], { t: 'x' }, keys[0], { ...keys[0] }]);
    expect(n?.map((k) => k.t)).toEqual([0, 4]);
    expect(normalizeCameraKeys([keys[0]])).toBeUndefined();
  });
});

describe('镜头数据', () => {
  it('规范化：未知预设无效，幅度和时长限制在范围内，幅度 1 不存', () => {
    expect(normalizeCamera({ preset: 'nope' })).toBeUndefined();
    expect(normalizeCamera({ preset: 'orbit-left', intensity: 9, duration: 0.1 })).toEqual({ preset: 'orbit-left', intensity: 2, duration: 0.5 });
    expect(normalizeCamera({ preset: 'truck', intensity: 1 })).toEqual({ preset: 'truck' });
  });

  it('设置镜头可撤销，连续拖动幅度合并为一步', () => {
    const store = new EditorStore(samplePresentation());
    const id = store.getState().doc.slides[0].id;
    store.dispatch(setSlideCamera(id, { preset: 'orbit-left', intensity: 0.5 }));
    store.dispatch(setSlideCamera(id, { preset: 'orbit-left', intensity: 0.8 }));
    expect(store.getState().doc.slides[0].camera).toEqual({ preset: 'orbit-left', intensity: 0.8 });
    store.undo();
    expect(store.getState().doc.slides[0].camera).toBeUndefined();
    store.redo();
    store.dispatch(setSlideCamera(id, undefined));
    expect('camera' in store.getState().doc.slides[0]).toBe(false);
  });
});

describe('自定义动画曲线', () => {
  it('贝塞尔曲线两端固定，线性曲线等于 x', () => {
    const ease = cubicBezier(0.42, 0, 0.58, 1);
    expect(ease(0)).toBeCloseTo(0);
    expect(ease(1)).toBeCloseTo(1);
    expect(ease(0.5)).toBeCloseTo(0.5);
    expect(cubicBezier(0, 0, 1, 1)(0.3)).toBeCloseTo(0.3);
  });
  it('规范化：x 限制在 0～1，y 允许回弹', () => {
    expect(normalizeBezier([-1, 3, 2, -2])).toEqual([0, 2, 1, -1]);
    expect(normalizeBezier([0.1, 0.2])).toBeUndefined();
  });
});
