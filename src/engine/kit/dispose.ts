import * as THREE from 'three';

/** 释放一棵对象树里所有几何体、材质和贴图（标记为共用的贴图除外，例如模型缓存里的贴图） */
export function disposeTree(obj: THREE.Object3D) {
  obj.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.geometry) m.geometry.dispose();
    const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
    for (const mat of mats) {
      for (const v of Object.values(mat as unknown as Record<string, unknown>)) {
        if (v instanceof THREE.Texture && !v.userData.shared) v.dispose();
      }
      const u = (mat as THREE.ShaderMaterial).uniforms;
      if (u) for (const k in u) if (u[k].value instanceof THREE.Texture && !u[k].value.userData.shared) u[k].value.dispose();
      mat.dispose();
    }
  });
}
