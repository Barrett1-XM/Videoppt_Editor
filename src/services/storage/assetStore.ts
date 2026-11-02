/**
 * 本机素材库：用户上传的音乐等大文件存在浏览器的 IndexedDB 里，文档里只记 "asset:<id>"。
 * 保存工程文件时把用到的素材一起打包进去，换电脑打开也不会丢。
 * 以后上云时，再实现一个同样接口的云端素材库即可。
 */
export interface StoredAsset {
  id: string;
  name: string;
  type: string;
  blob: Blob;
}

const DB = 'vppt-assets';
const STORE = 'assets';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'id' });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const req = fn(db.transaction(STORE, mode).objectStore(STORE));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  } finally {
    db.close();
  }
}

const newId = () => (crypto.randomUUID?.() ?? `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`).replace(/[^\w-]/g, '');

/** 只在这次打开期间有效的素材（离线放映文件自带的音乐）：放在内存里，不写进 IndexedDB */
const memory = new Map<string, StoredAsset>();

export const AssetStore = {
  /** 存一个文件，返回它的 id（文档里写成 "asset:<id>"） */
  async put(blob: Blob, name: string, id = newId()): Promise<string> {
    await tx('readwrite', (s) => s.put({ id, name, type: blob.type, blob } satisfies StoredAsset));
    return id;
  },
  async get(id: string): Promise<StoredAsset | undefined> {
    return memory.get(id) ?? tx<StoredAsset | undefined>('readonly', (s) => s.get(id));
  },
};

// ---- 打包进工程文件 ----

/** 工程文件里的素材：base64 编码的文件内容 */
export interface BundledAsset {
  name: string;
  type: string;
  data: string;
}

async function toBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

function fromBase64(data: string, type: string): Blob {
  const bin = atob(data);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type });
}

/** 把这些素材读出来，准备写进工程文件。本机找不到的素材跳过 */
export async function bundleAssets(ids: string[]): Promise<Record<string, BundledAsset>> {
  const out: Record<string, BundledAsset> = {};
  for (const id of ids) {
    const a = await AssetStore.get(id);
    if (a) out[id] = { name: a.name, type: a.type, data: await toBase64(a.blob) };
  }
  return out;
}

/** 打开工程文件时，把里面带的素材存进本机素材库（id 不变，文档里的引用继续有效） */
export async function restoreAssets(assets: Record<string, BundledAsset>) {
  for (const [id, a] of Object.entries(assets)) {
    if (/^[\w-]{4,64}$/.test(id) && typeof a?.data === 'string') await AssetStore.put(fromBase64(a.data, a.type || ''), a.name || id, id);
  }
}

/** 离线放映文件自带的素材：只放进内存（file:// 打开时浏览器的本机存储不一定可用） */
export function holdAssets(assets: Record<string, BundledAsset>) {
  for (const [id, a] of Object.entries(assets)) {
    if (typeof a?.data === 'string') memory.set(id, { id, name: a.name || id, type: a.type || '', blob: fromBase64(a.data, a.type || '') });
  }
}
