import type { EditorStore } from '../../core/store/EditorStore';
import { duplicateSlide, moveSlide, removeSlide } from '../../core/commands';
import { indexOfSlide } from '../../core/model/queries';

/**
 * 快捷键表。所有快捷键集中在这里，方便以后做"快捷键设置"和帮助面板。
 * keys 写法：mod = Ctrl（Windows）/ ⌘（Mac）；多个写法用 | 分隔。
 */
export interface UiActions {
  present(): void;
  saveProject(): void;
}

export interface Shortcut {
  keys: string;
  label: string;
  /** 光标在输入框里时是否也生效 */
  inInputs?: boolean;
  run(store: EditorStore, ui: UiActions): void;
}

const selectedIndex = (store: EditorStore) => {
  const s = store.getState();
  return indexOfSlide(s.doc, s.selectedId);
};
const selectAt = (store: EditorStore, i: number) => {
  const slides = store.getState().doc.slides;
  const s = slides[Math.max(0, Math.min(slides.length - 1, i))];
  if (s) store.select(s.id);
};

export const SHORTCUTS: Shortcut[] = [
  { keys: 'mod+z', label: '撤销', inInputs: true, run: (s) => s.undo() },
  { keys: 'mod+shift+z|mod+y', label: '重做', inInputs: true, run: (s) => s.redo() },
  { keys: 'mod+s', label: '保存工程文件', inInputs: true, run: (_s, ui) => ui.saveProject() },
  { keys: 'f5|mod+enter', label: '从当前页放映', inInputs: true, run: (_s, ui) => ui.present() },
  { keys: 'mod+d', label: '复制当前页', run: (s) => { const id = s.getState().selectedId; if (id) s.dispatch(duplicateSlide(id)); } },
  { keys: 'delete|backspace', label: '删除当前页', run: (s) => { const id = s.getState().selectedId; if (id) s.dispatch(removeSlide(id)); } },
  { keys: 'arrowup', label: '上一页', run: (s) => selectAt(s, selectedIndex(s) - 1) },
  { keys: 'arrowdown', label: '下一页', run: (s) => selectAt(s, selectedIndex(s) + 1) },
  { keys: 'alt+arrowup', label: '当前页上移', run: (s) => { const id = s.getState().selectedId; if (id) s.dispatch(moveSlide(id, selectedIndex(s) - 1)); } },
  { keys: 'alt+arrowdown', label: '当前页下移', run: (s) => { const id = s.getState().selectedId; if (id) s.dispatch(moveSlide(id, selectedIndex(s) + 1)); } },
];

/** 把键盘事件规范成 "mod+shift+z" 这样的字符串 */
export function eventToKeys(e: KeyboardEvent): string {
  const parts: string[] = [];
  if (e.ctrlKey || e.metaKey) parts.push('mod');
  if (e.altKey) parts.push('alt');
  if (e.shiftKey) parts.push('shift');
  parts.push(e.key.toLowerCase());
  return parts.join('+');
}

export function matchShortcut(e: KeyboardEvent, list = SHORTCUTS): Shortcut | undefined {
  const k = eventToKeys(e);
  return list.find((s) => s.keys.split('|').includes(k));
}
