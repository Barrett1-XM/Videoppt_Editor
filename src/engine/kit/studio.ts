import * as THREE from 'three';
import { canvasTexture } from './canvas';
import { excludeFromBounds } from './bounds';
import type { LookStyle } from '../look';

/**
 * 棚拍光：发布会上产品出场的那种布光。三盏灯 + 环境光：
 * - 主光：左前上方，给出明暗和高光
 * - 辅光：右前方，压暗部，不让暗面死黑
 * - 轮廓光：后上方，带一点主题色，勾出边缘，让产品从背景里"跳"出来
 * 深色风格对比强一些，浅色风格更柔和、更亮。
 */
export interface StudioLights {
  group: THREE.Group;
  /** 整体亮度（0～1），入场时可以从暗到亮 */
  setLevel(k: number): void;
}

/** 主光、辅光、环境光的基准强度（曝光 1 时） */
const LEVELS = {
  dark: { key: 1.7, fill: 0.45, rim: 1.8, hemi: 0.3 },
  light: { key: 0.75, fill: 0.25, rim: 0.45, hemi: 0.35 },
} as const;

/** 正对镜头的漫反射面在曝光 1 时受到的总光量（主光、辅光按入射角折算，加上环境光） */
function frontLight(dark: boolean): number {
  const l = dark ? LEVELS.dark : LEVELS.light;
  return l.key * 0.68 + l.fill * 0.61 + l.hemi;
}

/** 棚拍环境贴图（RoomEnvironment）给漫反射面的平均照度，环境强度为 1 时 */
const ENV_IRRADIANCE = 0.6;

/**
 * 测光：像摄影师给产品定曝光一样，按产品表面的颜色算出灯光该开多亮，
 * 让大面积的亮色表面落在 target（线性亮度）附近：白色耳机不会过曝发光，深色音箱也不会被压暗（最多开到 1）。
 * 深色风格的 target 低于泛光阈值，避免产品本身"发光"。envIntensity 是模型材质用的环境反射强度（同样按曝光缩放）。
 */
export function meterExposure(object: THREE.Object3D, style: LookStyle, envIntensity: number): number {
  const dark = style.tone === 'dark';
  const albedo = brightAlbedo(object);
  if (albedo <= 0) return 1;
  const target = dark ? 0.55 : 0.85;
  const light = frontLight(dark) + envIntensity * ENV_IRRADIANCE;
  return THREE.MathUtils.clamp(target / (albedo * light), 0.25, 1);
}

/**
 * 模型里"大面积的亮色"有多亮：按表面积给每种材质的反照率（线性亮度）排序，取面积上第 85 百分位，
 * 一小块白色 Logo 不会拉低整体曝光，大面积的白色外壳会。
 * 金属主要靠反射环境，不计入；带贴图的材质颜色乘一个典型的贴图平均亮度。
 */
export function brightAlbedo(object: THREE.Object3D): number {
  const MAP_MEAN = 0.45;
  const samples: { albedo: number; area: number }[] = [];
  object.updateWorldMatrix(true, true);
  object.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || !mesh.visible) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const area = surfaceArea(mesh) / mats.length;
    for (const m of mats) {
      if (!(m instanceof THREE.MeshStandardMaterial) || m.metalness > 0.5) continue;
      const c = m.color;
      const lum = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
      samples.push({ albedo: lum * (m.map ? MAP_MEAN : 1), area });
    }
  });
  const total = samples.reduce((n, s) => n + s.area, 0);
  if (total <= 0) return 0;
  samples.sort((x, y) => x.albedo - y.albedo);
  let acc = 0;
  for (const s of samples) {
    acc += s.area;
    if (acc >= total * 0.85) return s.albedo;
  }
  return samples[samples.length - 1].albedo;
}

/** 网格在世界坐标下的表面积 */
function surfaceArea(mesh: THREE.Mesh): number {
  const pos = mesh.geometry.getAttribute('position');
  if (!pos) return 0;
  const index = mesh.geometry.getIndex();
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const n = index ? index.count : pos.count;
  const at = (i: number) => (index ? index.getX(i) : i);
  let area = 0;
  for (let i = 0; i + 2 < n; i += 3) {
    a.fromBufferAttribute(pos, at(i)).applyMatrix4(mesh.matrixWorld);
    b.fromBufferAttribute(pos, at(i + 1)).applyMatrix4(mesh.matrixWorld);
    c.fromBufferAttribute(pos, at(i + 2)).applyMatrix4(mesh.matrixWorld);
    area += b.sub(a).cross(c.sub(a)).length() / 2;
  }
  return area;
}

export interface StudioOptions {
  /** 曝光倍数（默认 1），通常来自 meterExposure */
  exposure?: number;
}

export function studioLights(style: LookStyle, { exposure = 1 }: StudioOptions = {}): StudioLights {
  const dark = style.tone === 'dark';
  const L = dark ? LEVELS.dark : LEVELS.light;
  const group = new THREE.Group();
  // 强度按"正对镜头的漫反射面刚好不过曝"调：浅色风格里主光、辅光、环境光照在正面上加起来约等于 1；
  // 深色风格对比更强，暗面靠轮廓光勾边。轮廓光只照边缘，曝光降低时少降一些，保住轮廓
  const key = new THREE.DirectionalLight(0xffffff, L.key * exposure);
  key.position.set(-4, 5, 6);
  const fill = new THREE.DirectionalLight(0xffffff, L.fill * exposure);
  fill.position.set(5, 1.5, 4);
  const rimColor = new THREE.Color(1, 1, 1).lerp(style.accent, 0.45);
  const rim = new THREE.DirectionalLight(rimColor, L.rim * Math.sqrt(exposure));
  rim.position.set(1.5, 4, -6);
  const ambient = new THREE.HemisphereLight(0xffffff, dark ? 0x202024 : 0xd8dbe2, L.hemi * exposure);
  const lights: [THREE.Light, number][] = [[key, key.intensity], [fill, fill.intensity], [rim, rim.intensity], [ambient, ambient.intensity]];
  for (const [l] of lights) group.add(l);
  return {
    group,
    setLevel(k) {
      for (const [l, base] of lights) l.intensity = base * Math.max(0, k);
    },
  };
}

/**
 * 接触阴影：产品正下方一团柔和的影子，让东西"站在"地面上，而不是飘在空中。
 * 是一张径向渐变贴片，平放在地面上；width、depth 是影子的长宽（世界单位）。
 */
export interface ContactShadow {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
}

export function contactShadow(width: number, depth: number, style: LookStyle, strength = 1): ContactShadow {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  const a = (style.tone === 'dark' ? 0.75 : 0.32) * strength;
  for (let i = 0; i <= 12; i++) {
    const r = i / 12;
    grad.addColorStop(r, `rgba(0,0,0,${(a * Math.pow(1 - r, 2.2)).toFixed(4)})`);
  }
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);
  const mat = new THREE.MeshBasicMaterial({ map: canvasTexture(c), transparent: true, depthWrite: false });
  const mesh = excludeFromBounds(new THREE.Mesh(new THREE.PlaneGeometry(width, depth), mat));
  mesh.rotation.x = -Math.PI / 2;
  mesh.renderOrder = -1;
  return { mesh, mat };
}

/** 让材质反射棚拍环境：金属、玻璃、塑料都用它 */
export function withEnvironment<T extends THREE.MeshStandardMaterial>(mat: T, env: THREE.Texture, intensity = 1): T {
  mat.envMap = env;
  mat.envMapIntensity = intensity;
  return mat;
}
