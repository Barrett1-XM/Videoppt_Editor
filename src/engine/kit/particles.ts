import * as THREE from 'three';
import { seeded } from './random';

// ---------- 背景粒子：位置完全由时间决定 ----------

/** additive = false 时用普通混合（浅色背景上叠加发光看不见） */
export function makeParticles(count: number, seed: number, color: THREE.Color, spread = 14, size = 0.06, additive = true) {
  const rnd = seeded(seed);
  const pos = new Float32Array(count * 3);
  const phase = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    pos[i * 3] = (rnd() - 0.5) * spread * 1.8;
    pos[i * 3 + 1] = (rnd() - 0.5) * spread;
    pos[i * 3 + 2] = rnd() * 20;
    phase[i] = rnd();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('phase', new THREE.BufferAttribute(phase, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 }, color: { value: color.clone() }, opacity: { value: 1 }, size: { value: size }, speed: { value: 0.6 } },
    vertexShader: /* glsl */ `
      uniform float time; uniform float size; uniform float speed;
      attribute float phase; varying float vA;
      void main() {
        vec3 p = position;
        p.z = mod(p.z + time * speed, 20.0) - 14.0;
        p.y += sin(time * 0.3 + phase * 6.28) * 0.15;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = size * 900.0 / -mv.z;
        float edge = smoothstep(-14.0, -10.0, p.z) * (1.0 - smoothstep(3.0, 6.0, p.z));
        vA = edge * (0.35 + 0.65 * fract(phase * 7.0));
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 color; uniform float opacity; varying float vA;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float a = smoothstep(0.5, 0.0, d);
        float k = a * vA * opacity;
        #ifdef ADDITIVE
        gl_FragColor = vec4(color * k, 1.0);
        #else
        gl_FragColor = vec4(color, k);
        #endif
      }`,
    defines: additive ? { ADDITIVE: '' } : {},
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    transparent: true,
    depthWrite: false,
  });
  const points = new THREE.Points(geo, mat);
  return { points, mat };
}
