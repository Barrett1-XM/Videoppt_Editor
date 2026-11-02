import * as THREE from 'three';
import { canvasTexture, cssColor, roundRect } from './canvas';
import { withEnvironment } from './studio';
import type { LookStyle } from '../look';

/**
 * 3D 设备样机：手机、平板、笔记本电脑，屏幕里放用户的截图。全部用代码建模（没有外部模型文件），
 * 金属机身、玻璃面板反射棚拍环境，屏幕自发光（不受灯光影响，截图颜色准确）。
 *
 * 尺寸单位是世界单位，按真实比例：手机高 1.52、平板宽 2.3、笔记本宽 3.0。效果按需要整体缩放。
 * 每台设备的原点在机身中心（笔记本在底座底面中心），正面朝 +z（笔记本屏幕打开后朝 +z）。
 */

export type DeviceKind = 'phone' | 'tablet' | 'laptop';
export type DeviceFinish = 'graphite' | 'silver';

export const DEVICE_KINDS: readonly DeviceKind[] = ['phone', 'tablet', 'laptop'];

export interface Device {
  root: THREE.Group;
  kind: DeviceKind;
  /** 外形尺寸（世界单位）：宽、高、厚；笔记本是打开后的整体尺寸 */
  size: { w: number; h: number; d: number };
  /** 屏幕的宽高比（截图按这个比例裁切） */
  screenAspect: number;
  /** 屏幕玻璃上的一道反光：pos 0～1 从左上扫到右下，strength 0～1 */
  glare(pos: number, strength: number): void;
  /** 屏幕亮度（0 = 熄屏的黑玻璃，1 = 点亮） */
  setScreen(k: number): void;
  /** 笔记本开合（0 = 合上，1 = 打开约 105°）；手机、平板无效 */
  setOpen(k: number): void;
}

export interface DeviceOptions {
  style: LookStyle;
  environment: THREE.Texture;
  finish?: DeviceFinish;
  /** 没有截图时屏幕上的提示 */
  hint?: string;
}

// ---------- 几何 ----------

/** 以原点为中心的圆角矩形轮廓 */
function roundedRectShape(w: number, h: number, r: number): THREE.Shape {
  const x = -w / 2, y = -h / 2;
  const rr = Math.min(r, w / 2, h / 2);
  const s = new THREE.Shape();
  s.moveTo(x + rr, y);
  s.lineTo(x + w - rr, y);
  s.quadraticCurveTo(x + w, y, x + w, y + rr);
  s.lineTo(x + w, y + h - rr);
  s.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  s.lineTo(x + rr, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - rr);
  s.lineTo(x, y + rr);
  s.quadraticCurveTo(x, y, x + rr, y);
  return s;
}

/** 圆角矩形面片，UV 铺满 0～1（截图贴上去不变形） */
function roundedPlane(w: number, h: number, r: number): THREE.BufferGeometry {
  const geo = new THREE.ShapeGeometry(roundedRectShape(w, h, r), 12);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / w + 0.5, pos.getY(i) / h + 0.5);
  uv.needsUpdate = true;
  return geo;
}

/** 圆角厚板（机身）：外形正好 w × h × d，边缘有圆滑倒角，以原点为中心，正面朝 +z */
function slab(w: number, h: number, d: number, r: number, bevel = Math.min(0.012, d * 0.3)): THREE.BufferGeometry {
  const geo = new THREE.ExtrudeGeometry(roundedRectShape(w - bevel * 2, h - bevel * 2, Math.max(0.001, r - bevel)), {
    depth: Math.max(0.001, d - bevel * 2),
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 4,
    curveSegments: 14,
  });
  geo.translate(0, 0, -(d - bevel * 2) / 2);
  return geo;
}

// ---------- 材质 ----------

const FINISH: Record<DeviceFinish, { metal: string; back: string }> = {
  graphite: { metal: '#3c3e44', back: '#2a2b30' },
  silver: { metal: '#d9dbe0', back: '#e6e7ea' },
};

function materials(o: DeviceOptions) {
  const f = FINISH[o.finish ?? 'graphite'];
  const env = o.environment;
  // 深色风格里环境反射弱一些：机身像在暗场里被灯打亮，而不是泛着灰白（也避免高光触发辉光）
  const k = o.style.tone === 'dark' ? 0.6 : 1;
  return {
    metal: withEnvironment(new THREE.MeshPhysicalMaterial({ color: f.metal, metalness: 1, roughness: 0.3, clearcoat: 0.3 }), env, 1.1 * k),
    brushed: withEnvironment(new THREE.MeshStandardMaterial({ color: f.metal, metalness: 1, roughness: 0.48 }), env, k),
    back: withEnvironment(new THREE.MeshPhysicalMaterial({ color: f.back, metalness: 0.15, roughness: 0.38, clearcoat: 0.6, clearcoatRoughness: 0.25 }), env, 0.9 * k),
    glass: withEnvironment(new THREE.MeshPhysicalMaterial({ color: '#050506', metalness: 0, roughness: 0.06, clearcoat: 1, clearcoatRoughness: 0.04 }), env, k),
    lens: withEnvironment(new THREE.MeshPhysicalMaterial({ color: '#08090c', metalness: 0.4, roughness: 0.1, clearcoat: 1 }), env, 1.4 * k),
  };
}

// ---------- 屏幕 ----------

/** 屏幕画面：截图按屏幕比例居中裁切铺满；没有截图时画一个示意界面和上传提示 */
function screenCanvas(img: HTMLImageElement | undefined, aspect: number, o: DeviceOptions): HTMLCanvasElement {
  const H = 1400;
  const W = Math.round(H * aspect);
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d')!;
  if (img && img.naturalWidth) {
    const s = Math.max(W / img.naturalWidth, H / img.naturalHeight);
    const iw = img.naturalWidth * s, ih = img.naturalHeight * s;
    g.drawImage(img, (W - iw) / 2, (H - ih) / 2, iw, ih);
    return c;
  }
  const accent = o.style.accent;
  const deep = accent.clone().multiplyScalar(0.35);
  const bg = g.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, cssColor(deep));
  bg.addColorStop(1, cssColor(accent.clone().lerp(new THREE.Color(1, 1, 1), 0.15)));
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);
  // 示意界面：一张大卡片、几行内容条，看得出"这是一块屏幕"
  const u = Math.min(W, H) / 10;
  g.fillStyle = 'rgba(255,255,255,0.16)';
  roundRect(g, u * 0.8, u * 1.6, W - u * 1.6, H * 0.36, u * 0.5);
  g.fill();
  g.fillStyle = 'rgba(255,255,255,0.12)';
  for (let i = 0; i < 3; i++) {
    roundRect(g, u * 0.8, u * 1.6 + H * 0.36 + u * 0.6 + i * u * 1.35, (W - u * 1.6) * (i === 2 ? 0.6 : 1), u * 0.9, u * 0.3);
    g.fill();
  }
  g.fillStyle = 'rgba(255,255,255,0.92)';
  g.font = o.style.font('body', Math.max(28, u * 0.62), 600);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(o.hint ?? '在右侧上传截图', W / 2, u * 1.6 + H * 0.18);
  return c;
}

const glareVert = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;
/** 玻璃反光：一道斜向的亮带（pos 控制位置）+ 左上角一层很淡的固定反光 */
const glareFrag = /* glsl */ `
  uniform float pos;
  uniform float strength;
  uniform float gloss;
  varying vec2 vUv;
  void main() {
    float d = (vUv.x + (1.0 - vUv.y) * 0.6) / 1.6 - pos;
    float band = exp(-d * d / 0.0018) * 0.75 + exp(-d * d / 0.02) * 0.18;
    float still = gloss * smoothstep(0.75, 0.0, vUv.x + (1.0 - vUv.y));
    gl_FragColor = vec4(vec3(1.0), clamp(band * strength + still, 0.0, 1.0));
  }`;

interface Screen {
  group: THREE.Group;
  glare: Device['glare'];
  setScreen: Device['setScreen'];
}

/** 屏幕：自发光的截图 + 上面一层玻璃反光，正面朝 +z */
function screen(img: HTMLImageElement | undefined, w: number, h: number, r: number, o: DeviceOptions): Screen {
  const group = new THREE.Group();
  // 有辉光的画面风格里，屏幕亮度压到辉光阈值以下：截图保持清楚，不会糊成一团白光
  const level = o.style.def.bloom > 0 ? 0.66 : 1;
  const mat = new THREE.MeshBasicMaterial({
    map: canvasTexture(screenCanvas(img, w / h, o)), color: new THREE.Color(level, level, level), toneMapped: false, transparent: true,
  });
  const display = new THREE.Mesh(roundedPlane(w, h, r), mat);
  group.add(display);
  const glareMat = new THREE.ShaderMaterial({
    uniforms: { pos: { value: -1 }, strength: { value: 0 }, gloss: { value: 0.07 } },
    vertexShader: glareVert,
    fragmentShader: glareFrag,
    transparent: true,
    depthWrite: false,
  });
  const glare = new THREE.Mesh(roundedPlane(w, h, r), glareMat);
  glare.position.z = 0.0015;
  glare.renderOrder = 2;
  group.add(glare);
  return {
    group,
    glare(pos, strength) {
      glareMat.uniforms.pos.value = pos;
      glareMat.uniforms.strength.value = Math.max(0, strength);
    },
    setScreen(k) {
      mat.opacity = Math.max(0, Math.min(1, k));
      mat.visible = k > 0.001;
    },
  };
}

// ---------- 手机、平板 ----------

interface SlateSpec {
  w: number; h: number; d: number; r: number;
  bezel: number;
  /** 前置摄像头：灵动岛（手机）或小圆点（平板） */
  front: 'island' | 'dot';
  /** 后置摄像头模组的边长和镜头个数 */
  camera: { size: number; lenses: number };
}

const SLATES: Record<'phone' | 'tablet', SlateSpec> = {
  phone: { w: 0.74, h: 1.52, d: 0.082, r: 0.12, bezel: 0.026, front: 'island', camera: { size: 0.3, lenses: 3 } },
  tablet: { w: 2.3, h: 1.62, d: 0.062, r: 0.11, bezel: 0.075, front: 'dot', camera: { size: 0.2, lenses: 1 } },
};

function slateDevice(kind: 'phone' | 'tablet', img: HTMLImageElement | undefined, o: DeviceOptions): Device {
  const s = SLATES[kind];
  const m = materials(o);
  const root = new THREE.Group();

  // 机身：侧面是金属中框，背面是磨砂玻璃（ExtrudeGeometry 的第 0 组是正反两面，第 1 组是侧面）
  const body = new THREE.Mesh(slab(s.w, s.h, s.d, s.r), [m.back, m.metal]);
  root.add(body);

  // 正面：整块黑玻璃，屏幕嵌在里面
  const front = new THREE.Mesh(roundedPlane(s.w - 0.008, s.h - 0.008, s.r - 0.004), m.glass);
  front.position.z = s.d / 2 + 0.0004;
  root.add(front);
  const sw = s.w - s.bezel * 2, sh = s.h - s.bezel * 2;
  const scr = screen(img, sw, sh, Math.max(0.01, s.r - s.bezel * 0.9), o);
  scr.group.position.z = s.d / 2 + 0.0012;
  root.add(scr.group);

  // 前置摄像头
  const cam = new THREE.MeshBasicMaterial({ color: '#000000' });
  if (s.front === 'island') {
    const island = new THREE.Mesh(roundedPlane(0.2, 0.056, 0.028), cam);
    island.position.set(0, sh / 2 - 0.06, s.d / 2 + 0.0025);
    root.add(island);
  } else {
    const dot = new THREE.Mesh(new THREE.CircleGeometry(0.012, 20), cam);
    dot.position.set(0, s.h / 2 - s.bezel / 2, s.d / 2 + 0.0025);
    root.add(dot);
  }

  // 背面：摄像头模组（凸起的圆角方块）和镜头
  const bump = new THREE.Mesh(slab(s.camera.size, s.camera.size, 0.016, s.camera.size * 0.24, 0.004), [m.back, m.metal]);
  const bx = s.w / 2 - s.camera.size / 2 - 0.05, by = s.h / 2 - s.camera.size / 2 - 0.05;
  bump.position.set(bx, by, -s.d / 2 - 0.006);
  bump.rotation.y = Math.PI;
  root.add(bump);
  const lensR = s.camera.lenses > 1 ? s.camera.size * 0.19 : s.camera.size * 0.24;
  const spots: [number, number][] = s.camera.lenses > 1
    ? [[-0.25, 0.25], [-0.25, -0.25], [0.25, 0]]
    : [[0, 0]];
  for (const [ux, uy] of spots) {
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(lensR * 1.18, lensR * 1.18, 0.012, 28), m.metal);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(bx - ux * s.camera.size, by + uy * s.camera.size, -s.d / 2 - 0.018);
    root.add(ring);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(lensR, 28), m.lens);
    lens.rotation.y = Math.PI;
    lens.position.set(ring.position.x, ring.position.y, -s.d / 2 - 0.0245);
    root.add(lens);
  }

  // 侧键（手机）
  if (kind === 'phone') {
    const key = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.22, 0.03), m.metal);
    key.position.set(s.w / 2 + 0.004, 0.22, 0);
    root.add(key);
  }

  return {
    root, kind,
    size: { w: s.w, h: s.h, d: s.d },
    screenAspect: sw / sh,
    glare: scr.glare,
    setScreen: scr.setScreen,
    setOpen: () => {},
  };
}

// ---------- 笔记本 ----------

const LAPTOP = { w: 3.0, depth: 2.04, base: 0.07, lid: 0.034, lidH: 1.98, r: 0.1, bezel: 0.07 };
/** 打开时屏幕和底座的夹角（弧度，约 105°） */
const LAPTOP_OPEN = (105 * Math.PI) / 180;

/** 键盘区贴图：深色按键阵列 */
function keyboardCanvas(o: DeviceOptions): HTMLCanvasElement {
  const W = 1500, H = 560;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d')!;
  const silver = (o.finish ?? 'graphite') === 'silver';
  g.fillStyle = silver ? '#b9bcc2' : '#25262a';
  g.fillRect(0, 0, W, H);
  g.fillStyle = silver ? '#1d1e21' : '#0e0e10';
  const rows = [14, 14, 13, 12, 11];
  const gap = 10, keyH = (H - gap * (rows.length + 1)) / rows.length;
  rows.forEach((n, ri) => {
    const keyW = (W - gap * (n + 1)) / n;
    for (let k = 0; k < n; k++) {
      roundRect(g, gap + k * (keyW + gap), gap + ri * (keyH + gap), keyW, keyH, 10);
      g.fill();
    }
  });
  return c;
}

function laptopDevice(img: HTMLImageElement | undefined, o: DeviceOptions): Device {
  const L = LAPTOP;
  const m = materials(o);
  const root = new THREE.Group();

  // 底座：平放的圆角厚板（上表面在 y = base）
  const base = new THREE.Mesh(slab(L.w, L.depth, L.base, L.r), [m.brushed, m.brushed]);
  base.rotation.x = -Math.PI / 2;
  base.position.y = L.base / 2;
  root.add(base);
  const top = L.base + 0.0006;
  const keys = new THREE.Mesh(new THREE.PlaneGeometry(L.w * 0.84, L.depth * 0.36),
    new THREE.MeshStandardMaterial({ map: canvasTexture(keyboardCanvas(o)), roughness: 0.7, metalness: 0.1 }));
  keys.rotation.x = -Math.PI / 2;
  keys.position.set(0, top, -L.depth * 0.17);
  root.add(keys);
  const pad = new THREE.Mesh(roundedPlane(L.w * 0.36, L.depth * 0.27, 0.05),
    withEnvironment(new THREE.MeshStandardMaterial({ color: (o.finish ?? 'graphite') === 'silver' ? '#cfd2d7' : '#36383d', metalness: 0.9, roughness: 0.2 }), o.environment, 0.8));
  pad.rotation.x = -Math.PI / 2;
  pad.position.set(0, top, L.depth * 0.27);
  root.add(pad);

  // 屏幕盖：转轴在底座后边缘上方；盖子的下边缘在转轴处，竖直时屏幕朝 +z
  const hinge = new THREE.Group();
  hinge.position.set(0, L.base, -L.depth / 2 + 0.03);
  root.add(hinge);
  const lid = new THREE.Group();
  lid.position.set(0, L.lidH / 2, 0);
  hinge.add(lid);
  const shell = new THREE.Mesh(slab(L.w, L.lidH, L.lid, L.r), [m.brushed, m.brushed]);
  shell.position.z = L.lid / 2;
  lid.add(shell);
  const glass = new THREE.Mesh(roundedPlane(L.w - 0.01, L.lidH - 0.01, L.r - 0.005), m.glass);
  glass.position.z = L.lid + 0.0005;
  lid.add(glass);
  const sw = L.w - L.bezel * 2, sh = L.lidH - L.bezel * 2 - 0.04;
  const scr = screen(img, sw, sh, 0.02, o);
  scr.group.position.set(0, 0.02, L.lid + 0.0013);
  lid.add(scr.group);
  const cam = new THREE.Mesh(new THREE.CircleGeometry(0.012, 20), new THREE.MeshBasicMaterial({ color: '#000000' }));
  cam.position.set(0, L.lidH / 2 - L.bezel / 2 + 0.01, L.lid + 0.002);
  lid.add(cam);

  const setOpen = (k: number) => {
    const angle = Math.max(0, Math.min(1, k)) * LAPTOP_OPEN;
    // angle = 0：合上（屏幕朝下扣在底座上）；angle = 90°：竖直
    hinge.rotation.x = Math.PI / 2 - angle;
  };
  setOpen(1);

  const openH = L.base + Math.sin(LAPTOP_OPEN) * L.lidH;
  return {
    root, kind: 'laptop',
    size: { w: L.w, h: openH, d: L.depth },
    screenAspect: sw / sh,
    glare: scr.glare,
    setScreen: scr.setScreen,
    setOpen,
  };
}

/** 建一台设备。img 是屏幕截图（没有就显示示意界面和上传提示） */
export function buildDevice(kind: DeviceKind, img: HTMLImageElement | undefined, o: DeviceOptions): Device {
  return kind === 'laptop' ? laptopDevice(img, o) : slateDevice(kind, img, o);
}
