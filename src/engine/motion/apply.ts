import * as THREE from 'three';
import type { ResolvedMotion } from '../../core/motion/motion';
import { seg } from '../kit/easing';
import { PRESETS, easingFunction, fullState, type MotionState } from './presets';

/**
 * 把入场动画作用到一个元素上。效果的 update(t) 先把画面摆好，这里再在上面叠加入场偏移，
 * 画完这一帧后调用返回的 restore 撤掉修改——这样不会污染效果自己维护的状态，
 * 也就不会出现"每帧乘一次透明度越乘越小"的问题，画面依然是时间的纯函数。
 */

export type Restore = () => void;

/** 把对象树里所有材质的透明度乘上 f（同一个材质只乘一次），记录还原步骤 */
export function scaleOpacity(root: THREE.Object3D, f: number, undo: Restore[], seen: Set<THREE.Material>) {
  if (f >= 1) return;
  root.traverse((o) => {
    const mat = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
    for (const m of Array.isArray(mat) ? mat : mat ? [mat] : []) {
      if (seen.has(m)) continue;
      seen.add(m);
      const u = (m as THREE.ShaderMaterial).uniforms?.opacity;
      if (u && typeof u.value === 'number') {
        const v = u.value;
        u.value = v * f;
        undo.push(() => { u.value = v; });
      } else {
        const v = m.opacity;
        m.opacity = v * f;
        undo.push(() => { m.opacity = v; });
      }
    }
  });
}

/** 在对象当前的变换上叠加一个状态（位移、缩放、旋转），记录还原步骤 */
export function offsetTransform(o: THREE.Object3D, s: MotionState, undo: Restore[]) {
  const p = o.position.clone(), r = o.rotation.clone(), sc = o.scale.clone();
  o.position.set(p.x + s.x, p.y + s.y, p.z + s.z);
  o.rotation.set(r.x + s.rx, r.y + s.ry, r.z + s.rz);
  o.scale.set(sc.x * s.scale, sc.y * s.scale, sc.z * s.scale);
  undo.push(() => { o.position.copy(p); o.rotation.copy(r); o.scale.copy(sc); });
}

/** 元素里可以逐个入场的部件（文字的每个字），由 TextLine 等积木登记在 userData.motionUnits 上 */
function collectUnits(root: THREE.Object3D): THREE.Object3D[] {
  const units: THREE.Object3D[] = [];
  root.traverse((o) => {
    const list = o.userData.motionUnits as THREE.Object3D[] | undefined;
    if (list) units.push(...list);
  });
  return units;
}

/**
 * 按动效强度放大或缩小动作（位移、旋转、缩放），见 core/motion/intensity.ts。
 * 透明度不变（淡入照样淡入），到位时 state 是单位值，乘完还是单位值，所以停住的画面不变。
 */
export function amplify(s: MotionState, a: number): MotionState {
  if (a === 1) return s;
  return {
    opacity: s.opacity,
    x: s.x * a, y: s.y * a, z: s.z * a,
    rx: s.rx * a, ry: s.ry * a, rz: s.rz * a,
    scale: Math.max(0.001, 1 + (s.scale - 1) * a),
  };
}

/**
 * 在时间 t（已乘过整体节奏）把入场动画 m 叠加到元素 target 上，返回还原函数。
 * amplitude 是动效强度的幅度倍数（1 = 标准）。逐字预设在元素里找不到文字时，退化成整体入场。
 */
export function applyEnterMotion(target: THREE.Object3D, m: ResolvedMotion, t: number, amplitude = 1): Restore {
  const preset = PRESETS[m.preset];
  if (!preset) return () => {};
  const ease = easingFunction(m.easing);
  const undo: Restore[] = [];
  const units = preset.perUnit ? collectUnits(target) : [];

  if (units.length) {
    const n = units.length;
    const span = n > 1 ? m.duration * (preset.unitSpan ?? 0.5) : m.duration;
    const stagger = n > 1 ? (m.duration - span) / (n - 1) : 0;
    units.forEach((u, i) => {
      const s = amplify(fullState(preset.state(ease(seg(t, m.delay + i * stagger, span)), { index: i, count: n })), amplitude);
      offsetTransform(u, s, undo);
      scaleOpacity(u, s.opacity, undo, new Set());
    });
  } else {
    const s = amplify(fullState(preset.state(ease(seg(t, m.delay, m.duration)), { index: 0, count: 1 })), amplitude);
    offsetTransform(target, s, undo);
    scaleOpacity(target, s.opacity, undo, new Set());
  }
  return () => { for (let i = undo.length - 1; i >= 0; i--) undo[i](); };
}
