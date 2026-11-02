import type { Presentation } from '../../core/model/types';
import { parseProjectBundle } from '../../core/io/projectFile';
import { registerEffects } from '../../effects';
import { registerTemplates } from '../../templates';
import { preferEmbeddedFonts } from '../../engine';
import { holdAssets, type BundledAsset } from '../../services/storage/assetStore';
import { SHOW_DATA_ID, type ShowFileData } from '../../services/export/showFile';

/**
 * 离线放映文件的启动：文件里带着文档时（见 services/export/showFile.ts），不进编辑器，直接进放映界面。
 * 返回 null 表示这是普通的编辑器页面。
 */
export function loadShow(): Presentation | null {
  const el = document.getElementById(SHOW_DATA_ID);
  if (!el?.textContent) return null;
  const data = JSON.parse(el.textContent) as ShowFileData;
  if (data.fonts === 'embedded') preferEmbeddedFonts();
  // 字体没内嵌时用缺省来源：有网时在线加载，没网时很快失败、用系统字体
  registerEffects();
  registerTemplates();
  const { doc, assets } = parseProjectBundle(JSON.stringify(data.project));
  holdAssets(assets as Record<string, BundledAsset>);
  return doc;
}
