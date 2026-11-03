import type * as THREE from 'three';
import { trackStateAt, type BuildTrack } from '../../core/builds/schedule';
import { EMPHASIS } from './emphasis';
import { PRESETS, easingFunction, fullState, IDENTITY_STATE, type MotionState } from './presets';
import { amplify, applyEnterMotion, offsetTransform, scaleOpacity, type Restore } from './apply';

/**
 * 把点击动画（core/builds）作用到一个东西上，规则和入场动画一样：在当前摆好的样子上临时叠加，
 * 画完这一帧后调用返回的函数还原。
 *
 * - 出现：就是入场动画，开始时刻换成排好的时刻；还没开始时整个不画。
 * - 消失：入场动画倒着播；播完后整个不画。
 * - 强调：叠加在上面（放大、变暗、抖动……），几个强调同时起作用时叠在一起。
 */
export function applyBuildTrack(target: THREE.Object3D, track: BuildTrack, t: number, amplitude = 1): Restore {
  const state = trackStateAt(track, t);
  const undo: Restore[] = [];
  const v = state.visibility;
  if (v) {
    const e = v.event;
    const hidden = e.kind === 'enter' ? v.progress <= 0 : v.progress >= 1;
    if (hidden) {
      const was = target.visible;
      target.visible = false;
      undo.push(() => { target.visible = was; });
    } else if (e.kind === 'enter') {
      undo.push(applyEnterMotion(target, { preset: e.preset, easing: e.easing, delay: e.begin, duration: e.duration }, t, amplitude));
    } else {
      // 倒着播入场：k 从 1 走回 0
      const preset = PRESETS[e.preset];
      if (preset) {
        const k = easingFunction(e.easing)(1 - v.progress);
        applyState(target, amplify(fullState(preset.state(k, { index: 0, count: 1 })), amplitude), undo);
      }
    }
  }
  if (state.emphasis.length) {
    let s: MotionState = { ...IDENTITY_STATE };
    for (const { event, progress } of state.emphasis) {
      const impl = EMPHASIS[event.preset];
      if (impl) s = compose(s, fullState(impl(progress, easingFunction(event.easing))));
    }
    applyState(target, amplify(s, amplitude), undo);
  }
  return () => { for (let i = undo.length - 1; i >= 0; i--) undo[i](); };
}

function applyState(target: THREE.Object3D, s: MotionState, undo: Restore[]) {
  offsetTransform(target, s, undo);
  scaleOpacity(target, s.opacity, undo, new Set());
}

/** 两个偏移叠在一起：位移、旋转相加，缩放、透明度相乘 */
function compose(a: MotionState, b: MotionState): MotionState {
  return {
    opacity: a.opacity * b.opacity,
    x: a.x + b.x, y: a.y + b.y, z: a.z + b.z,
    rx: a.rx + b.rx, ry: a.ry + b.ry, rz: a.rz + b.rz,
    scale: a.scale * b.scale,
  };
}
