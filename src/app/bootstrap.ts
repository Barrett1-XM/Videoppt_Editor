import { registerEffects } from '../effects';
import { EditorStore } from '../core/store/EditorStore';
import { samplePresentation } from '../core/io/samples';
import { restoreDraft, startAutosave } from '../services/storage/autosave';
import { localStorageAdapter } from '../services/storage/storage';

/**
 * 启动顺序：登记效果 → 恢复草稿（没有就用示例）→ 创建状态仓库 → 开始自动保存。
 * 以后的登录、云端同步、插件加载也在这里接入。
 */
export function bootstrap() {
  registerEffects();
  const doc = restoreDraft(localStorageAdapter) ?? samplePresentation();
  const store = new EditorStore(doc);
  startAutosave(store, localStorageAdapter);
  return { store };
}
