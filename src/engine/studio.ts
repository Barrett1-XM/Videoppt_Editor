import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

/**
 * 棚拍环境贴图：金属、玻璃表面要有东西可反射才像真的。用 three 自带的"摄影棚房间"生成一张
 * 预过滤的环境贴图（PMREM），每个渲染器生成一次、所有页面共用。贴图标记为共用，页面销毁时不会被释放。
 */
const environments = new WeakMap<THREE.WebGLRenderer, THREE.Texture>();

export function studioEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
  let env = environments.get(renderer);
  if (!env) {
    const pmrem = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    env = pmrem.fromScene(room, 0.035).texture;
    env.userData.shared = true;
    room.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      (m.material as THREE.Material | undefined)?.dispose();
    });
    pmrem.dispose();
    environments.set(renderer, env);
  }
  return env;
}
