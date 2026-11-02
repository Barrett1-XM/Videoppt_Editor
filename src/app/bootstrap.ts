import { registerEffects } from '../effects';
import { registerTemplates } from '../templates';
import { EditorStore } from '../core/store/EditorStore';
import { samplePresentation } from '../core/io/samples';
import { restoreDraft, startAutosave } from '../services/storage/autosave';
import { localStorageAdapter } from '../services/storage/storage';
import { GOOGLE_FONTS, css2Source, selfHostedSource, setFontSources, type FontSource } from '../engine';

/**
 * 字体从哪里下载：按构建时的环境变量，自建 → 镜像 → Google Fonts 依次尝试（见 docs/FONTS.md）。
 * 什么都没配时只用 Google Fonts，和以前一样。
 */
function fontSources(env: ImportMetaEnv): FontSource[] {
  const list: FontSource[] = [];
  if (env.VITE_FONT_BASE) list.push(selfHostedSource(env.VITE_FONT_BASE));
  if (env.VITE_FONT_CSS2) list.push(css2Source('字体镜像', env.VITE_FONT_CSS2));
  if (env.VITE_FONT_GOOGLE !== 'false') list.push(GOOGLE_FONTS);
  return list;
}

/**
 * 启动顺序：设置字体来源 → 登记效果和模板 → 恢复草稿（没有就用示例）→ 创建状态仓库 → 开始自动保存。
 * 以后的登录、云端同步、插件加载也在这里接入。
 */
export function bootstrap() {
  setFontSources(fontSources(import.meta.env));
  registerEffects();
  registerTemplates(); // 要在恢复草稿之前：草稿里的 templateId 只有登记过才会保留
  const doc = restoreDraft(localStorageAdapter) ?? samplePresentation();
  const store = new EditorStore(doc);
  startAutosave(store, localStorageAdapter);
  return { store };
}
