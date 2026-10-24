import * as THREE from 'three';
import { canvasTexture } from './canvas';

export interface GlowOptions {
  /** 强度倍数（画进贴图的透明度），画面风格的光晕强度从这里生效 */
  gain?: number;
  /** 叠加发光（深色背景）或普通混合（浅色背景上是一团柔和的色块） */
  additive?: boolean;
}

/** 柔和的径向光晕贴片 */
export function makeGlow(color: THREE.Color, size: number, o: GlowOptions = {}) {
  const gain = Math.max(0, o.gain ?? 1);
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
  // (1-r)^3 衰减：边缘斜率为 0，不会看到光晕的边界
  for (let i = 0; i <= 16; i++) {
    const r = i / 16;
    g.addColorStop(r, `rgba(255,255,255,${Math.min(1, Math.pow(1 - r, 3) * gain).toFixed(4)})`);
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  const mat = new THREE.MeshBasicMaterial({
    map: canvasTexture(c),
    color,
    transparent: true,
    blending: o.additive === false ? THREE.NormalBlending : THREE.AdditiveBlending,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size, size), mat);
  return { mesh, mat };
}
