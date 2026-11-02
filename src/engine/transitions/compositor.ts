import * as THREE from 'three';

/**
 * 转场合成：把上一页和这一页各自渲染好的画面（含后期）按转场方式混合，画到屏幕上。
 * 每种转场是着色器里的一个分支，进度 progress 从 0（全是上一页）到 1（全是这一页）。
 * id 和 core/transitions/catalog.ts 对应（有单元测试保证）。
 */
export const TRANSITION_MODES: Record<string, number> = {
  black: 0,
  crossfade: 1,
  zoom: 2,
  whip: 3,
  leak: 4,
  blur: 5,
  morph: 6,
  pan: 7,
};

/** 一镜到底：两页之间的间隔（页宽的比例）、镜头拉远到多大（1 = 正好一页） */
const PAN_GAP = 0.08;
const PAN_ZOOM = 1.55;

const fragmentShader = /* glsl */ `
  #define PAN_GAP ${PAN_GAP.toFixed(3)}
  #define PAN_ZOOM ${PAN_ZOOM.toFixed(3)}
  uniform sampler2D tFrom;
  uniform sampler2D tTo;
  uniform float progress;
  uniform int mode;
  uniform float aspect;
  uniform vec3 dip;
  varying vec2 vUv;

  vec4 blurH(sampler2D t, vec2 uv, float amt) {
    vec4 c = vec4(0.0);
    for (int i = -4; i <= 4; i++) c += texture2D(t, uv + vec2(float(i) * amt / 4.0, 0.0));
    return c / 9.0;
  }
  vec4 blurV(sampler2D t, vec2 uv, float amt) {
    vec4 c = vec4(0.0);
    for (int i = -4; i <= 4; i++) c += texture2D(t, uv + vec2(0.0, float(i) * amt / 4.0));
    return c / 9.0;
  }
  // 超出 0~1 的部分画黑，不要拉伸边缘像素
  vec4 sampleIn(sampler2D t, vec2 uv) {
    vec2 inside = step(vec2(0.0), uv) * step(uv, vec2(1.0));
    return texture2D(t, uv) * inside.x * inside.y;
  }

  // 一镜到底的"世界"：上一页在 [0,1]，这一页在它右边隔一道缝；缝和外面是压暗的底色
  vec4 panWorld(vec2 w) {
    if (w.y >= 0.0 && w.y <= 1.0) {
      if (w.x >= 0.0 && w.x <= 1.0) return texture2D(tFrom, w);
      float x = w.x - (1.0 + PAN_GAP);
      if (x >= 0.0 && x <= 1.0) return texture2D(tTo, vec2(x, w.y));
    }
    return vec4(dip * 0.78, 1.0);
  }

  void main() {
    float p = progress;
    float e = smoothstep(0.0, 1.0, p);
    float bell = sin(p * 3.14159265);
    vec4 c;
    if (mode == 0) {
      // 黑场：先暗下去，再亮起来（浅色风格是"白场"：淡到底色再出来）
      vec4 dc = vec4(dip, 1.0);
      c = p < 0.5 ? mix(dc, texture2D(tFrom, vUv), 1.0 - p * 2.0) : mix(dc, texture2D(tTo, vUv), p * 2.0 - 1.0);
    } else if (mode == 1) {
      // 叠化
      c = mix(texture2D(tFrom, vUv), texture2D(tTo, vUv), e);
    } else if (mode == 2) {
      // 穿越缩放：上一页向镜头冲过来，这一页从远处拉回，带径向模糊
      vec2 d = vUv - 0.5;
      vec4 a = vec4(0.0), b = vec4(0.0);
      for (int i = 0; i < 8; i++) {
        float f = 1.0 + float(i) * 0.02 * bell;
        a += texture2D(tFrom, 0.5 + d / ((1.0 + e * 3.0) * f));
        b += texture2D(tTo, 0.5 + d * (1.0 + (1.0 - e) * 0.8) / f);
      }
      c = mix(a / 8.0, b / 8.0, smoothstep(0.35, 0.65, p));
    } else if (mode == 3) {
      // 甩镜：两页一起横向甩过，带运动模糊
      float blur = bell * 0.12;
      vec2 ua = vUv + vec2(e, 0.0);
      vec2 ub = vUv - vec2(1.0 - e, 0.0);
      c = blurH(tFrom, ua, blur) * step(ua.x, 1.0) + blurH(tTo, ub, blur) * step(0.0, ub.x);
    } else if (mode == 4) {
      // 漏光：叠化的同时一束暖光扫过
      vec2 q = (vUv - vec2(0.1 + 0.8 * p, 0.6)) * vec2(aspect, 1.0);
      vec3 leak = vec3(1.0, 0.55, 0.25) * bell * 1.3 * smoothstep(1.3, 0.0, length(q));
      c = mix(texture2D(tFrom, vUv), texture2D(tTo, vUv), smoothstep(0.3, 0.7, p));
      c.rgb += leak;
    } else if (mode == 6) {
      // 平滑：配上对的元素已经在两页里摆到同一个位置（Engine.morphBoxes），这里只把两页叠化
      c = mix(texture2D(tFrom, vUv), texture2D(tTo, vUv), smoothstep(0.1, 0.9, p));
    } else if (mode == 7) {
      // 一镜到底：镜头先拉远看到两页，横移过去，再推近；移得快的时候带一点运动模糊
      float zoom = 1.0 + (PAN_ZOOM - 1.0) * smoothstep(0.0, 0.4, p) * (1.0 - smoothstep(0.6, 1.0, p));
      float travel = smoothstep(0.15, 0.85, p);
      vec2 center = vec2(0.5 + travel * (1.0 + PAN_GAP), 0.5);
      float smear = 0.05 * bell * bell;
      vec2 base = center + (vUv - 0.5) * zoom;
      vec4 acc = vec4(0.0);
      for (int i = 0; i < 8; i++) acc += panWorld(base + vec2((float(i) / 7.0 - 0.5) * smear, 0.0));
      c = acc / 8.0;
    } else {
      // 模糊推移：竖直推过去，中间最模糊
      float blur = bell * 0.05;
      vec4 a = blurV(tFrom, vUv + vec2(0.0, e * 0.2), blur);
      vec4 b = blurV(tTo, vUv - vec2(0.0, (1.0 - e) * 0.2), blur);
      c = mix(a, b, e);
    }
    gl_FragColor = vec4(c.rgb, 1.0);
  }`;

export class TransitionCompositor {
  private scene = new THREE.Scene();
  private camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private material = new THREE.ShaderMaterial({
    uniforms: {
      tFrom: { value: null }, tTo: { value: null }, progress: { value: 0 }, mode: { value: 0 }, aspect: { value: 16 / 9 },
      dip: { value: new THREE.Vector3(0, 0, 0) },
    },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader,
    depthTest: false,
    depthWrite: false,
  });

  constructor() {
    this.scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material));
  }

  /** dip：黑场转场中间那一刻的颜色（sRGB） */
  render(renderer: THREE.WebGLRenderer, from: THREE.Texture, to: THREE.Texture, preset: string, progress: number, aspect: number, dip: [number, number, number] = [0, 0, 0]) {
    const u = this.material.uniforms;
    u.dip.value.set(...dip);
    u.tFrom.value = from;
    u.tTo.value = to;
    u.progress.value = progress;
    u.mode.value = TRANSITION_MODES[preset] ?? TRANSITION_MODES.crossfade;
    u.aspect.value = aspect;
    renderer.setRenderTarget(null);
    renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.material.dispose();
    (this.scene.children[0] as THREE.Mesh).geometry.dispose();
  }
}
