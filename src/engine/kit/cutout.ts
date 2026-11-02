import * as THREE from 'three';
import { canvasTexture } from './canvas';
import { excludeFromBounds } from './bounds';

/**
 * 抠好图的产品照（透明底 PNG）：按图片自己的轮廓显示，一道扫光只扫在产品上（按透明度遮住），
 * 下面一个渐隐的倒影。不透明的照片也能用，只是会显示成一块矩形。
 */
const vert = /* glsl */ `
  varying vec2 vUv;
  varying vec2 vWorld;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorld = wp.xy;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }`;
const frag = /* glsl */ `
  uniform sampler2D map;
  uniform float opacity;
  uniform float shineX;
  uniform float shineStrength;
  uniform vec3 shineColor;
  uniform float reflection;
  varying vec2 vUv;
  varying vec2 vWorld;
  void main() {
    vec2 uv = reflection > 0.5 ? vec2(vUv.x, 1.0 - vUv.y) : vUv;
    vec4 c = texture2D(map, uv);
    // 扫光是斜的一条（x 随 y 偏移），只加在产品不透明的部分
    float d = vWorld.x + vWorld.y * 0.35 - shineX;
    c.rgb += shineColor * exp(-d * d / 0.08) * shineStrength * c.a;
    // 倒影：越往下越淡
    float fade = reflection > 0.5 ? 0.28 * smoothstep(0.55, 1.0, vUv.y) : 1.0;
    gl_FragColor = vec4(c.rgb, c.a * opacity * fade);
  }`;

export interface Cutout {
  group: THREE.Group;
  width: number;
  height: number;
  setOpacity(a: number): void;
  /** 扫光位置（世界坐标 x）、强度和颜色 */
  shine(x: number, strength: number, color?: THREE.Color): void;
}

export function cutoutImage(img: HTMLImageElement, height: number, o: { reflection?: boolean } = {}): Cutout {
  const c = document.createElement('canvas');
  const scale = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
  c.width = Math.max(1, Math.round(img.naturalWidth * scale));
  c.height = Math.max(1, Math.round(img.naturalHeight * scale));
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
  const tex = canvasTexture(c);
  const width = (height * c.width) / c.height;
  const make = (reflection: boolean) => new THREE.ShaderMaterial({
    uniforms: {
      map: { value: tex },
      opacity: { value: 1 },
      shineX: { value: -100 },
      shineStrength: { value: 0 },
      shineColor: { value: new THREE.Color(1, 1, 1) },
      reflection: { value: reflection ? 1 : 0 },
    },
    vertexShader: vert,
    fragmentShader: frag,
    transparent: true,
    depthWrite: false,
  });
  const group = new THREE.Group();
  const mats = [make(false)];
  group.add(new THREE.Mesh(new THREE.PlaneGeometry(width, height), mats[0]));
  if (o.reflection !== false) {
    const rm = make(true);
    mats.push(rm);
    const refl = excludeFromBounds(new THREE.Mesh(new THREE.PlaneGeometry(width, height), rm));
    refl.position.y = -height - 0.02;
    group.add(refl);
  }
  return {
    group, width, height,
    setOpacity(a) { for (const m of mats) m.uniforms.opacity.value = a; },
    shine(x, strength, color) {
      for (const m of mats) {
        m.uniforms.shineX.value = x;
        m.uniforms.shineStrength.value = strength;
        if (color) m.uniforms.shineColor.value.copy(color);
      }
    },
  };
}
