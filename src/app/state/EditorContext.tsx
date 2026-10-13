import { createContext, useContext, useSyncExternalStore } from 'react';
import type { EditorState, EditorStore } from '../../core/store/EditorStore';
import { findSlide } from '../../core/model/queries';

/** 把核心层的 EditorStore 接入 React。组件只通过这些 hook 读状态、发命令。 */
const Ctx = createContext<EditorStore | null>(null);

export const EditorProvider = Ctx.Provider;

export function useEditorStore(): EditorStore {
  const s = useContext(Ctx);
  if (!s) throw new Error('useEditorStore 必须在 EditorProvider 里使用');
  return s;
}

/** 订阅一部分状态。selector 返回值不变时组件不会重渲染。 */
export function useEditor<T>(selector: (s: EditorState) => T): T {
  const store = useEditorStore();
  return useSyncExternalStore(store.subscribe, () => selector(store.getState()));
}

export function useDocument() {
  return useEditor((s) => s.doc);
}

export function useSelectedSlide() {
  return useEditor((s) => findSlide(s.doc, s.selectedId) ?? s.doc.slides[0]);
}
