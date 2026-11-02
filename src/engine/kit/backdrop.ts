import * as THREE from 'three';
import type { Backdrop } from '../../core/looks/catalog';
import { canvasTexture } from './canvas';
import { makeParticles } from './particles';
import { makeGlow } from './glow';
import { seeded } from './random';

/**
 * 背景装饰：画面风格决定画哪一种（粒子、光斑、网格……），效果只决定疏密和什么时候淡入。
 * 和效果一样，update(t) 是时间的纯函数。
 */
export interface BackdropOptions {
  kind: Backdrop;
  seed: number;
  /** 疏密倍数，1 = 标准 */
  density: number;
  accent: THREE.Color;
  /** 和背景反差最大的颜色：深色风格是白，浅色风格是深色文字色 */
  ink: THREE.Color;
  /** 叠加发光（深色风格）或普通混合（浅色风格） */
  additive: boolean;
}

export interface BackdropPart {
  object: THREE.Object3D;
  /** opacity：效果给的整体淡入（0～1） */
  update(t: number, opacity: number): void;
}

const blendingOf = (additive: boolean) => (additive ? THREE.AdditiveBlending : THREE.NormalBlending);

function particles(o: BackdropOptions): BackdropPart {
  const { points, mat } = makeParticles(Math.round(500 * o.density), o.seed, o.accent, 14, 0.05, o.additive);
  return {
    object: points,
    update(t, a) { mat.uniforms.time.value = t; mat.uniforms.opacity.value = a; },
  };
}

/** 大颗、虚焦的圆形光斑，缓慢漂浮 */
function bokeh(o: BackdropOptions): BackdropPart {
  const rnd = seeded(o.seed);
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.55, 'rgba(255,255,255,0.85)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const tex = canvasTexture(c);
  const light = o.accent.clone().lerp(new THREE.Color(1, 1, 1), o.additive ? 0.45 : 0.55);
  const group = new THREE.Group();
  const n = Math.round(8 + 10 * o.density);
  const spots = Array.from({ length: n }, () => {
    const mat = new THREE.MeshBasicMaterial({
      map: tex, color: rnd() < 0.5 ? o.accent : light, transparent: true, depthWrite: false, blending: blendingOf(o.additive),
    });
    const size = 1 + rnd() * 2.8;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size, size), mat);
    const base = new THREE.Vector3((rnd() - 0.5) * 18, (rnd() - 0.5) * 10, -3 - rnd() * 5);
    mesh.position.copy(base);
    group.add(mesh);
    return { mesh, mat, base, phase: rnd() * 6.28, speed: 0.5 + rnd(), alpha: (o.additive ? 0.1 : 0.16) + rnd() * 0.18 };
  });
  return {
    object: group,
    update(t, a) {
      for (const s of spots) {
        s.mesh.position.x = s.base.x + Math.sin(t * 0.08 * s.speed + s.phase) * 0.8;
        s.mesh.position.y = s.base.y + Math.cos(t * 0.06 * s.speed + s.phase) * 0.45;
        s.mat.opacity = a * s.alpha * (0.85 + 0.15 * Math.sin(t * 0.5 + s.phase));
      }
    },
  };
}

/** 透视地面网格，缓缓向镜头流动，远处有一道地平线光 */
function grid(o: BackdropOptions): BackdropPart {
  const group = new THREE.Group();
  const verts: number[] = [];
  const X = 30, Z0 = -44, Z1 = 8, Y = -2.6;
  for (let x = -X; x <= X; x += 1.2) verts.push(x, Y, Z0, x, Y, Z1);
  for (let z = Z0; z <= Z1; z += 1.2) verts.push(-X, Y, z, X, Y, z);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  const mat = new THREE.ShaderMaterial({
    uniforms: { color: { value: o.accent.clone() }, opacity: { value: 0 } },
    vertexShader: /* glsl */ `
      varying float vZ;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vZ = wp.z;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 color; uniform float opacity; varying float vZ;
      void main() {
        float a = smoothstep(-40.0, -6.0, vZ) * (1.0 - smoothstep(2.0, 7.0, vZ)) * opacity;
        #ifdef ADDITIVE
        gl_FragColor = vec4(color * a, 1.0);
        #else
        gl_FragColor = vec4(color, a);
        #endif
      }`,
    defines: o.additive ? { ADDITIVE: '' } : {},
    transparent: true, depthWrite: false, blending: blendingOf(o.additive),
  });
  const lines = new THREE.LineSegments(geo, mat);
  group.add(lines);
  const horizon = makeGlow(o.accent, 1, { additive: o.additive });
  horizon.mesh.scale.set(46, 4, 1);
  horizon.mesh.position.set(0, Y + 0.8, -30);
  group.add(horizon.mesh);
  return {
    object: group,
    update(t, a) {
      lines.position.z = (t * 0.5) % 1.2;
      mat.uniforms.opacity.value = 0.55 * a;
      horizon.mat.opacity = 0.5 * a;
    },
  };
}

/** 偏在一侧的细线同心圆，有的是断开的弧，慢慢转 */
function rings(o: BackdropOptions): BackdropPart {
  const rnd = seeded(o.seed);
  const group = new THREE.Group();
  group.position.set(3.8, 0.6, -4);
  const parts = Array.from({ length: 7 }, (_, i) => {
    const r = 2.2 + i * 1.15;
    const arc = i % 3 === 1 ? Math.PI * (0.6 + rnd() * 0.8) : Math.PI * 2;
    const mat = new THREE.MeshBasicMaterial({
      color: i === 2 ? o.accent : o.ink, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: blendingOf(o.additive),
    });
    const mesh = new THREE.Mesh(new THREE.RingGeometry(r, r + 0.014, 180, 1, rnd() * Math.PI * 2, arc), mat);
    group.add(mesh);
    return { mesh, mat, dir: i % 2 ? -1 : 1, alpha: i === 2 ? 0.45 : 0.1 + rnd() * 0.08 };
  });
  return {
    object: group,
    update(t, a) {
      for (const [i, p] of parts.entries()) {
        p.mesh.rotation.z = t * 0.025 * p.dir * (1 + i * 0.15);
        p.mat.opacity = a * p.alpha;
      }
    },
  };
}

/** 半调点阵：一圈圈波纹从中心扩散，点随之变大变小 */
function dots(o: BackdropOptions): BackdropPart {
  const cols = 56, rows = 32, w = 24, h = 13.5;
  const pos = new Float32Array(cols * rows * 3);
  let k = 0;
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    pos[k++] = (i / (cols - 1) - 0.5) * w;
    pos[k++] = (j / (rows - 1) - 0.5) * h;
    pos[k++] = -3;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 }, color: { value: (o.additive ? o.accent : o.ink).clone() }, opacity: { value: 0 } },
    vertexShader: /* glsl */ `
      uniform float time; varying float vS;
      void main() {
        float d = length(position.xy * vec2(1.0, 1.3) - vec2(3.0, -1.0));
        vS = 0.35 + 0.65 * (0.5 + 0.5 * sin(d * 0.9 - time * 1.1));
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = vS * 0.12 * 900.0 / -mv.z;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 color; uniform float opacity; varying float vS;
      void main() {
        float a = smoothstep(0.5, 0.42, length(gl_PointCoord - 0.5)) * opacity;
        #ifdef ADDITIVE
        gl_FragColor = vec4(color * a, 1.0);
        #else
        gl_FragColor = vec4(color, a);
        #endif
      }`,
    defines: o.additive ? { ADDITIVE: '' } : {},
    transparent: true, depthWrite: false, blending: blendingOf(o.additive),
  });
  return {
    object: new THREE.Points(geo, mat),
    update(t, a) { mat.uniforms.time.value = t; mat.uniforms.opacity.value = (o.additive ? 0.35 : 0.13) * a; },
  };
}

/** 几条流动的细丝带，像墨线或丝绸 */
function waves(o: BackdropOptions): BackdropPart {
  const rnd = seeded(o.seed);
  const group = new THREE.Group();
  const parts = Array.from({ length: 5 }, (_, i) => {
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        time: { value: 0 }, opacity: { value: 0 }, color: { value: (i === 1 ? o.accent : o.ink).clone() },
        y0: { value: -1.6 + i * 0.35 + (rnd() - 0.5) * 0.3 }, amp: { value: 0.35 + rnd() * 0.5 },
        freq: { value: 0.22 + rnd() * 0.18 }, speed: { value: 0.15 + rnd() * 0.2 }, phase: { value: rnd() * 6.28 },
      },
      vertexShader: /* glsl */ `
        uniform float time; uniform float y0; uniform float amp; uniform float freq; uniform float speed; uniform float phase;
        varying float vEdge;
        void main() {
          vec3 p = position;
          float x = p.x;
          p.y += y0 + amp * sin(x * freq + time * speed + phase) + amp * 0.4 * sin(x * freq * 2.3 - time * speed * 1.7);
          vEdge = smoothstep(12.0, 6.0, abs(x));
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 color; uniform float opacity; varying float vEdge;
        void main() {
          float a = vEdge * opacity;
          #ifdef ADDITIVE
          gl_FragColor = vec4(color * a, 1.0);
          #else
          gl_FragColor = vec4(color, a);
          #endif
        }`,
      defines: o.additive ? { ADDITIVE: '' } : {},
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: blendingOf(o.additive),
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(24, 0.022 + rnd() * 0.02, 240, 1), mat);
    mesh.position.z = -2.5 - i * 0.4;
    group.add(mesh);
    return { mat, alpha: i === 1 ? 0.5 : 0.14 + rnd() * 0.1 };
  });
  return {
    object: group,
    update(t, a) {
      for (const p of parts) { p.mat.uniforms.time.value = t; p.mat.uniforms.opacity.value = a * p.alpha; }
    },
  };
}

const BUILDERS: Record<Backdrop, (o: BackdropOptions) => BackdropPart> = {
  particles, bokeh, grid, rings, dots, waves,
  none: () => ({ object: new THREE.Group(), update() {} }),
};

export function makeBackdrop(o: BackdropOptions): BackdropPart {
  const part = BUILDERS[o.kind](o);
  // 页面背景可以关掉风格装饰（见 SlideView.setDecor），靠这个标记找到它
  part.object.userData[DECOR_TAG] = true;
  return part;
}

/** 背景装饰对象上的标记 */
export const DECOR_TAG = 'backdropDecor';
