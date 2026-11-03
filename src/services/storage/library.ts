import type { BrandKit, Presentation } from '../../core/model/types';
import { loadProject, serializeProject } from '../../core/io/projectFile';
import { normalizeBrand } from '../../core/brand/brand';

/**
 * 本机资料库：用户自己的模板（"我的模板"）和品牌套件（"我的品牌"），存在浏览器的 IndexedDB 里，
 * 换一份演示、关掉再打开都还在。模板里用到的素材（视频、模型、音乐）本来就在本机素材库里，引用照样有效。
 * 以后上云时，再实现一个同样接口的云端资料库即可。
 */

export interface UserTemplateRecord {
  id: string;
  name: string;
  /** 保存时间（毫秒） */
  savedAt: number;
  /** 页数（列表里显示，不用解析整份文档） */
  slides: number;
  /** 封面缩略图（JPEG data URL） */
  cover?: string;
  /** 演示文档（工程文件的 JSON） */
  doc: string;
}

export interface BrandRecord {
  id: string;
  savedAt: number;
  brand: BrandKit;
}

const DB = 'vppt-library';
const TEMPLATES = 'templates';
const BRANDS = 'brands';
type StoreName = typeof TEMPLATES | typeof BRANDS;

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore(TEMPLATES, { keyPath: 'id' });
      req.result.createObjectStore(BRANDS, { keyPath: 'id' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx<T>(store: StoreName, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const req = fn(db.transaction(store, mode).objectStore(store));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  } finally {
    db.close();
  }
}

const newId = () => (crypto.randomUUID?.() ?? `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`).replace(/[^\w-]/g, '');
const newestFirst = <T extends { savedAt: number }>(list: T[]) => list.sort((a, b) => b.savedAt - a.savedAt);

/** 变化通知：存、删之后，打开着的列表刷新 */
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((l) => l());

export const Library = {
  subscribe(fn: () => void) {
    listeners.add(fn);
    return () => { listeners.delete(fn); };
  },

  // ---- 我的模板 ----
  async listTemplates(): Promise<UserTemplateRecord[]> {
    return newestFirst(await tx<UserTemplateRecord[]>(TEMPLATES, 'readonly', (s) => s.getAll()));
  },
  async saveTemplate(name: string, doc: Presentation, cover?: string): Promise<UserTemplateRecord> {
    const record: UserTemplateRecord = { id: newId(), name, savedAt: Date.now(), slides: doc.slides.length, cover, doc: serializeProject(doc) };
    await tx(TEMPLATES, 'readwrite', (s) => s.put(record));
    changed();
    return record;
  },
  async renameTemplate(id: string, name: string): Promise<void> {
    const r = await tx<UserTemplateRecord | undefined>(TEMPLATES, 'readonly', (s) => s.get(id));
    if (!r) return;
    await tx(TEMPLATES, 'readwrite', (s) => s.put({ ...r, name }));
    changed();
  },
  async removeTemplate(id: string): Promise<void> {
    await tx(TEMPLATES, 'readwrite', (s) => s.delete(id));
    changed();
  },
  /** 读出模板里的演示（经过迁移和规范化；坏数据抛错） */
  templateDocument(r: UserTemplateRecord): Presentation {
    return loadProject(JSON.parse(r.doc));
  },

  // ---- 我的品牌 ----
  async listBrands(): Promise<BrandRecord[]> {
    const all = await tx<BrandRecord[]>(BRANDS, 'readonly', (s) => s.getAll());
    return newestFirst(all.flatMap((r) => {
      const brand = normalizeBrand(r.brand);
      return brand ? [{ ...r, brand }] : [];
    }));
  },
  /** 存一个品牌；同名的品牌直接覆盖 */
  async saveBrand(brand: BrandKit): Promise<void> {
    const same = brand.name ? (await Library.listBrands()).find((r) => r.brand.name === brand.name) : undefined;
    await tx(BRANDS, 'readwrite', (s) => s.put({ id: same?.id ?? newId(), savedAt: Date.now(), brand } satisfies BrandRecord));
    changed();
  },
  async removeBrand(id: string): Promise<void> {
    await tx(BRANDS, 'readwrite', (s) => s.delete(id));
    changed();
  },
};
