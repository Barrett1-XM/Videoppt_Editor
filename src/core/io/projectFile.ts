import type { Presentation } from '../model/types';
import { migrate } from '../model/migrate';
import { normalizePresentation } from '../model/validate';
import { ASSET_PREFIX, isAssetRef } from '../music/catalog';
import { EffectCatalog } from '../effects/catalog';

/** 工程文件（.vppt.json）的读写。所有外部来源的文档都走 parseProject：迁移 → 校验修复。 */

export const PROJECT_EXTENSION = '.vppt.json';

/**
 * 序列化工程文件。assets 是文档引用的本机素材（例如上传的音乐，base64），
 * 一起写进文件的 assets 字段，换一台电脑打开也完整。素材的读写在 services/storage/assetStore.ts。
 */
export function serializeProject(doc: Presentation, assets?: Record<string, unknown>): string {
  return JSON.stringify(assets && Object.keys(assets).length ? { ...doc, assets } : doc, null, 2);
}

/** 解析工程文件，连同里面打包的素材（原样返回，由调用方存进素材库） */
export function parseProjectBundle(text: string): { doc: Presentation; assets: Record<string, unknown> } {
  const doc = parseProject(text);
  const raw = JSON.parse(text) as { assets?: unknown };
  const assets = raw.assets && typeof raw.assets === 'object' && !Array.isArray(raw.assets) ? (raw.assets as Record<string, unknown>) : {};
  return { doc, assets };
}

/** 文档引用了哪些本机素材（id 列表，不重复）：上传的音乐、页面里的 3D 模型、视频和 3D 模型元素 */
export function assetRefs(doc: Presentation): string[] {
  const refs = new Set<string>();
  const add = (v: unknown) => { if (typeof v === 'string' && isAssetRef(v)) refs.add(v.slice(ASSET_PREFIX.length)); };
  add(doc.music?.src);
  for (const slide of doc.slides) {
    const meta = EffectCatalog.get(slide.effect);
    for (const f of meta?.fields ?? []) if (f.kind === 'model') add(slide.props[f.key]);
    for (const o of slide.objects ?? []) if (o.kind === 'video' || o.kind === 'model') add(o.src);
  }
  for (const o of doc.master?.objects ?? []) if (o.kind === 'video' || o.kind === 'model') add(o.src);
  add(doc.brand?.logo);
  return [...refs];
}

export function parseProject(text: string): Presentation {
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { throw new Error('文件不是有效的 JSON'); }
  return normalizePresentation(migrate(raw));
}

/** 解析一个已经是对象的文档（例如本地草稿） */
export function loadProject(raw: unknown): Presentation {
  return normalizePresentation(migrate(raw));
}
