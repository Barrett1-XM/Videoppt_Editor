import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { ASSET_PREFIX, isAssetRef } from '../core/music/catalog';

/**
 * 素材加载（带缓存）：图片、3D 模型。以后换成云端素材库，只需要改这里和素材库的解析函数。
 */

// ---------- 素材库引用 ----------

/** 把 "asset:<id>" 解析成文件内容。素材库在 services 层，由应用启动时注入（引擎不直接依赖存储） */
export type AssetResolver = (id: string) => Promise<Blob | undefined>;

let resolver: AssetResolver = async () => undefined;

export function setAssetResolver(fn: AssetResolver) {
  resolver = fn;
}

// ---------- 图片 ----------

const images = new Map<string, Promise<HTMLImageElement | undefined>>();

export function loadImage(src: string): Promise<HTMLImageElement | undefined> {
  if (!src) return Promise.resolve(undefined);
  let p = images.get(src);
  if (!p) {
    p = new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(undefined);
      img.src = src;
    });
    images.set(src, p);
  }
  return p;
}

// ---------- 视频 ----------

const videos = new Map<string, Promise<string | undefined>>();

/**
 * 视频文件（素材库引用）的地址：读出文件做成 blob 地址，同一个文件只读一次、一直留着
 * （同一个视频可能在好几页、好几个画面里同时播）。找不到时返回 undefined，画面上只显示封面。
 */
export function loadVideoUrl(src: string): Promise<string | undefined> {
  if (!src || !isAssetRef(src)) return Promise.resolve(undefined);
  let p = videos.get(src);
  if (!p) {
    p = resolver(src.slice(ASSET_PREFIX.length)).then((blob) => (blob ? URL.createObjectURL(blob) : undefined), () => undefined);
    videos.set(src, p);
  }
  return p;
}

// ---------- 3D 模型 ----------

/** 加载好的模型原件。每一页拿到的是 cloneModel 出来的副本，原件留在缓存里 */
const models = new Map<string, Promise<THREE.Object3D | undefined>>();

/**
 * 加载 .glb 模型（素材库引用）。失败（文件不在本机、格式不对、用了不支持的压缩）返回 undefined，
 * 页面显示占位模型，不报错。
 */
export function loadModel(src: string): Promise<THREE.Object3D | undefined> {
  if (!src || !isAssetRef(src)) return Promise.resolve(undefined);
  let p = models.get(src);
  if (!p) {
    p = (async () => {
      try {
        const blob = await resolver(src.slice(ASSET_PREFIX.length));
        if (!blob) return undefined;
        const gltf = await new GLTFLoader().parseAsync(await blob.arrayBuffer(), '');
        return gltf.scene;
      } catch {
        return undefined;
      }
    })();
    models.set(src, p);
  }
  return p.then((m) => (m ? cloneModel(m) : undefined));
}

/**
 * 模型副本：几何体和材质也复制一份（贴图共用），这样页面销毁时释放副本不会弄坏缓存里的原件。
 * 贴图标记成共用，disposeTree 会跳过它们。
 */
function cloneModel(source: THREE.Object3D): THREE.Object3D {
  const copy = source.clone(true);
  copy.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.geometry = mesh.geometry.clone();
    const clone = (m: THREE.Material) => {
      const c = m.clone();
      for (const v of Object.values(c as unknown as Record<string, unknown>)) {
        if (v instanceof THREE.Texture) v.userData.shared = true;
      }
      return c;
    };
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(clone) : clone(mesh.material);
  });
  return copy;
}
