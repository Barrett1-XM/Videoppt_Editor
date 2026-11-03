import * as THREE from 'three';
import { canvasTexture } from './canvas';
import { withEnvironment } from './studio';
import type { LookStyle } from '../look';

/**
 * 没有上传模型时的示意产品：一台圆柱形智能音箱（织物外壳、亮面顶盖、主题色灯环），
 * 用代码建模，放在这里既是占位，也让模板打开就是一页完整的产品展示。原点在底面中心。
 */
export function placeholderSpeaker(style: LookStyle, env: THREE.Texture): THREE.Group {
  const dark = style.tone === 'dark';
  const group = new THREE.Group();
  const R = 0.62, H = 1.7, r = 0.12;

  // 外壳：旋转体轮廓（底部圆角 → 直边 → 顶部圆角）
  const profile: THREE.Vector2[] = [new THREE.Vector2(0, 0)];
  for (let i = 0; i <= 8; i++) {
    const a = -Math.PI / 2 + (i / 8) * (Math.PI / 2);
    profile.push(new THREE.Vector2(R - r + Math.cos(a) * r, r + Math.sin(a) * r));
  }
  for (let i = 0; i <= 8; i++) {
    const a = (i / 8) * (Math.PI / 2);
    profile.push(new THREE.Vector2(R - r + Math.cos(a) * r, H - r + Math.sin(a) * r));
  }
  profile.push(new THREE.Vector2(0, H));
  const fabric = new THREE.MeshStandardMaterial({ map: fabricTexture(dark), roughness: 0.92, metalness: 0 });
  group.add(new THREE.Mesh(new THREE.LatheGeometry(profile, 96), fabric));

  // 顶盖：亮面黑玻璃 + 主题色灯环
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(R - 0.05, R - 0.05, 0.02, 96),
    withEnvironment(new THREE.MeshPhysicalMaterial({ color: '#0b0c0f', roughness: 0.12, clearcoat: 1 }), env, dark ? 0.7 : 1));
  cap.position.y = H + 0.004;
  group.add(cap);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(R - 0.17, 0.014, 12, 128),
    new THREE.MeshBasicMaterial({ color: style.accent.clone().lerp(new THREE.Color(1, 1, 1), 0.25), toneMapped: false }));
  ring.rotation.x = Math.PI / 2;
  ring.position.y = H + 0.018;
  group.add(ring);

  // 底座：一圈金属
  const base = new THREE.Mesh(new THREE.CylinderGeometry(R - 0.04, R - 0.06, 0.05, 96),
    withEnvironment(new THREE.MeshStandardMaterial({ color: dark ? '#4a4c52' : '#c9ccd2', metalness: 1, roughness: 0.32 }), env, dark ? 0.7 : 1));
  base.position.y = 0.025;
  group.add(base);
  return group;
}

/** 织物纹理：细密的错位小点 */
function fabricTexture(dark: boolean): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = dark ? '#3a3c43' : '#b4b7bd';
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = dark ? '#26282d' : '#9a9da4';
  for (let y = 0; y < c.height; y += 6) {
    for (let x = (y / 6) % 2 ? 3 : 0; x < c.width; x += 6) {
      g.beginPath();
      g.arc(x, y, 1.6, 0, Math.PI * 2);
      g.fill();
    }
  }
  const tex = canvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  return tex;
}

/**
 * 把任意模型摆进 maxW × maxH 的框：等比缩放、水平居中、底面落在 y = 0（套一层容器，不改模型自己的变换）。
 * 也给模型里的金属、塑料材质配上棚拍环境反射（模型自己带了环境贴图的不动）。返回容器和缩放后的宽高。
 */
export function fitModel(model: THREE.Object3D, maxW: number, maxH: number, env: THREE.Texture, envIntensity: number) {
  const holder = new THREE.Group();
  holder.add(model);
  const box = new THREE.Box3().setFromObject(holder);
  const size = box.getSize(new THREE.Vector3());
  const s = Math.min(maxH / Math.max(1e-6, size.y), maxW / Math.max(1e-6, size.x, size.z));
  const center = box.getCenter(new THREE.Vector3());
  holder.scale.setScalar(s);
  holder.position.set(-center.x * s, -box.min.y * s, -center.z * s);
  model.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      if (m instanceof THREE.MeshStandardMaterial && !m.envMap) withEnvironment(m, env, envIntensity);
    }
  });
  return { object: holder, w: size.x * s, h: size.y * s };
}
