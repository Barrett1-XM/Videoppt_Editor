import type { Presentation } from '../../core/model/types';
import { PROJECT_EXTENSION, assetRefs, parseProjectBundle, serializeProject } from '../../core/io/projectFile';
import { saveFile } from '../../services/platform/saveFile';
import { bundleAssets, restoreAssets, type BundledAsset } from '../../services/storage/assetStore';

/** 界面上的"文件"操作，菜单和快捷键共用 */

/** 保存工程文件，连同用到的本机素材（上传的音乐） */
export async function saveProjectFile(doc: Presentation) {
  const assets = await bundleAssets(assetRefs(doc));
  return saveFile(`${doc.title || '演示'}${PROJECT_EXTENSION}`, new Blob([serializeProject(doc, assets)], { type: 'application/json' }));
}

export async function openProjectFile(file: File): Promise<Presentation> {
  const { doc, assets } = parseProjectBundle(await file.text());
  await restoreAssets(assets as Record<string, BundledAsset>);
  return doc;
}
