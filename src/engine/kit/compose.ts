import * as THREE from 'three';
import { easeInOutCubic, lerp, seg } from './easing';
import { STAGE } from '../../core/layout/stage';
import { stageFrame } from '../../core/layout/aspect';

/**
 * 构图工具：画面尺寸、安全区、网格排布、整体淡入。版式（同一种页面的不同摆法）都用这里的尺寸，
 * 保证所有页面的边距一致，换版式、换风格时东西不会贴边或出画。
 */

/** 镜头在标准机位时 z = 0 平面上画面的宽高（舞台单位），定义在核心层，这里转出给效果用 */
export { STAGE };

/**
 * 安全区：文字和图片都放在这个范围内（左右各留约 6%，上下各留约 7%），
 * 镜头轻微推拉、手机上看时也不会贴边。
 */
export const SAFE = { left: -4.9, right: 4.9, top: 2.75, bottom: -2.75 } as const;
export const SAFE_W = SAFE.right - SAFE.left;
export const SAFE_H = SAFE.top - SAFE.bottom;

/** 有标题的页面里，标题行的中心高度，以及标题下面内容区的上沿 */
export const TITLE_Y = 2.3;
export const CONTENT_TOP = 1.55;

/** 宽为 width 的东西放进 maxW 里需要的缩放（不放大） */
export const fitScale = (width: number, maxW: number) => (width > maxW ? maxW / width : 1);

/** n 个宽为 w 的格子以 gap 为间距水平排开、整体居中于 cx 时，每个格子的中心 x */
export function rowCenters(n: number, w: number, gap: number, cx = 0): number[] {
  const total = n * w + (n - 1) * gap;
  return Array.from({ length: n }, (_, i) => cx - total / 2 + w / 2 + i * (w + gap));
}

/**
 * 在 availW 里放 n 个格子：格子宽度不超过 maxW，间距 gap。返回格子宽度和中心 x。
 * 条目少时格子保持 maxW 居中，条目多时自动变窄。
 */
export function fitRow(n: number, availW: number, maxW: number, gap: number, cx = 0) {
  const w = Math.min(maxW, (availW - (n - 1) * gap) / n);
  return { w, xs: rowCenters(n, w, gap, cx) };
}

/** n 个条目排成网格时的列数：每行最多 maxCols 个，并尽量让各行数量接近（5 个 → 3 + 2） */
export function gridColumns(n: number, maxCols: number): number {
  const rows = Math.ceil(n / maxCols);
  return Math.ceil(n / rows);
}

/**
 * 整体透明度控制：记下对象树里每个材质的原始透明度，之后 set(a) 都按"原始值 × a"设置。
 * 每帧直接设置绝对值，所以仍然是时间的纯函数。
 */
export function opacityControl(root: THREE.Object3D): (a: number) => void {
  const entries: { set: (v: number) => void; base: number }[] = [];
  const seen = new Set<THREE.Material>();
  root.traverse((o) => {
    const mat = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
    for (const m of Array.isArray(mat) ? mat : mat ? [mat] : []) {
      if (seen.has(m)) continue;
      seen.add(m);
      const u = (m as THREE.ShaderMaterial).uniforms?.opacity;
      if (u && typeof u.value === 'number') entries.push({ base: u.value, set: (v) => { u.value = v; } });
      else { m.transparent = true; entries.push({ base: m.opacity, set: (v) => { m.opacity = v; } }); }
    }
  });
  return (a) => { for (const e of entries) e.set(e.base * a); };
}

/**
 * 页面标准的镜头：从 from 机位缓缓推到标准机位（z = 10 附近），之后保持极轻微的呼吸感。
 * 所有新版式都用它，构图按标准机位设计。
 */
export function settleCamera(cam: THREE.PerspectiveCamera, t: number, from: [number, number, number], dur = 4, rest = 10) {
  const o = easeInOutCubic(seg(t, 0, dur));
  const drift = Math.sin(t * 0.18) * 0.08 * o;
  cam.position.set(lerp(from[0], 0, o) + drift, lerp(from[1], 0, o), lerp(from[2], rest, o));
  cam.lookAt(0, 0, 0);
}

/**
 * 压在照片上的暗色渐变，让上面的白字看得清。side 是最暗的一边，strength 是最暗处的不透明度。
 */
export function shadeOverlay(w: number, h: number, side: 'bottom' | 'left' | 'full', strength = 0.7) {
  const c = document.createElement('canvas');
  c.width = side === 'left' ? 256 : 4;
  c.height = side === 'left' ? 4 : 256;
  const g = c.getContext('2d')!;
  const grad = side === 'left' ? g.createLinearGradient(0, 0, c.width, 0) : g.createLinearGradient(0, c.height, 0, 0);
  if (side === 'full') {
    grad.addColorStop(0, `rgba(0,0,0,${strength})`);
    grad.addColorStop(1, `rgba(0,0,0,${strength * 0.55})`);
  } else {
    grad.addColorStop(0, `rgba(0,0,0,${strength})`);
    grad.addColorStop(0.55, `rgba(0,0,0,${strength * 0.35})`);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
  }
  g.fillStyle = grad;
  g.fillRect(0, 0, c.width, c.height);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false });
  return { mesh: new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat), mat };
}

/**
 * 铺满画面的平面在 z 处需要的尺寸（标准机位，留 margin 倍余量给推镜头和轻微晃动）。
 * aspect 是画面的宽高比（EffectContext.aspect）：不是 16:9 时按整个画面铺满，见 core/layout/aspect.ts。
 */
export function bleedSize(z: number, aspect: number, margin = 1.12): { w: number; h: number } {
  const dist = 10 - z;
  // 16:9 时这个深度上画面的高度，再按整个画面相对设计区的大小放大
  const k = (2 * dist * Math.tan((35 / 2) * (Math.PI / 180)) * margin) / STAGE.h;
  const frame = stageFrame(aspect);
  return { w: frame.w * k, h: frame.h * k };
}
