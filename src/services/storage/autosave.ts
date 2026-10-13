import type { EditorStore } from '../../core/store/EditorStore';
import type { Presentation } from '../../core/model/types';
import { loadProject, serializeProject } from '../../core/io/projectFile';
import type { StorageAdapter } from './storage';

/** 当前草稿的键。v1 时代的键也读，读到后会自动迁移到新结构。 */
const KEY = 'vppt.draft';
const LEGACY_KEYS = ['video-ppt-deck-v1'];

/** 读回上次的草稿（读不出来就返回 null，由调用方决定用示例） */
export function restoreDraft(storage: StorageAdapter): Presentation | null {
  for (const key of [KEY, ...LEGACY_KEYS]) {
    const raw = storage.read(key);
    if (!raw) continue;
    try { return loadProject(JSON.parse(raw)); } catch { /* 坏数据：跳过 */ }
  }
  return null;
}

/** 文档一变就（节流后）写入草稿。返回取消函数。 */
export function startAutosave(store: EditorStore, storage: StorageAdapter, delay = 400) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let lastDoc = store.getState().doc;
  const flush = () => storage.write(KEY, serializeProject(store.getState().doc));
  const unsub = store.subscribe(() => {
    const doc = store.getState().doc;
    if (doc === lastDoc) return;
    lastDoc = doc;
    clearTimeout(timer);
    timer = setTimeout(flush, delay);
  });
  const onHide = () => flush();
  window.addEventListener('pagehide', onHide);
  return () => { unsub(); clearTimeout(timer); window.removeEventListener('pagehide', onHide); };
}
