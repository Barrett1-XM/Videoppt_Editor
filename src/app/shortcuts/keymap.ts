import type { EditorStore } from '../../core/store/EditorStore';
import { duplicateSlide, moveSlide, removeSlide, setElementHidden, setElementLayout } from '../../core/commands';
import { findSlide, indexOfSlide } from '../../core/model/queries';
import { resolveLayout } from '../../core/layout';

/**
 * 快捷键表。所有快捷键集中在这里，方便以后做"快捷键设置"和帮助面板。
 * keys 写法：mod = Ctrl（Windows）/ ⌘（Mac）；多个写法用 | 分隔。
 * 同一个键可以有多条：按顺序取第一条 when 成立的（例如选中元素时方向键移动元素，否则切换页面）。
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
  /** 生效条件，不填表示总是生效 */
  when?(store: EditorStore): boolean;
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

/** 方向键微调元素的步长（舞台单位，画面宽约 11.2） */
const NUDGE = 0.05;
const NUDGE_BIG = 0.25;

const hasElement = (store: EditorStore) => store.getState().selectedElement !== null;

/** 把选中的元素挪动一点；连按会合并成一步撤销 */
function nudge(store: EditorStore, dx: number, dy: number) {
  const { doc, selectedId, selectedElement } = store.getState();
  const slide = findSlide(doc, selectedId);
  if (!slide || !selectedElement) return;
  const l = resolveLayout(slide.elements?.[selectedElement]);
  store.dispatch(setElementLayout(slide.id, selectedElement, { dx: l.dx + dx, dy: l.dy + dy }, '移动元素'));
}

const elementShortcuts: Shortcut[] = [
  { keys: 'escape', label: '取消选择元素', when: hasElement, run: (s) => s.selectElement(null) },
  {
    keys: 'delete|backspace', label: '隐藏选中元素', when: hasElement,
    run: (s) => {
      const { selectedId, selectedElement } = s.getState();
      if (selectedId && selectedElement) s.dispatch(setElementHidden(selectedId, selectedElement, true));
      s.selectElement(null);
    },
  },
  { keys: 'arrowleft', label: '元素左移', when: hasElement, run: (s) => nudge(s, -NUDGE, 0) },
  { keys: 'arrowright', label: '元素右移', when: hasElement, run: (s) => nudge(s, NUDGE, 0) },
  { keys: 'arrowup', label: '元素上移', when: hasElement, run: (s) => nudge(s, 0, NUDGE) },
  { keys: 'arrowdown', label: '元素下移', when: hasElement, run: (s) => nudge(s, 0, -NUDGE) },
  { keys: 'shift+arrowleft', label: '元素左移（大步）', when: hasElement, run: (s) => nudge(s, -NUDGE_BIG, 0) },
  { keys: 'shift+arrowright', label: '元素右移（大步）', when: hasElement, run: (s) => nudge(s, NUDGE_BIG, 0) },
  { keys: 'shift+arrowup', label: '元素上移（大步）', when: hasElement, run: (s) => nudge(s, 0, NUDGE_BIG) },
  { keys: 'shift+arrowdown', label: '元素下移（大步）', when: hasElement, run: (s) => nudge(s, 0, -NUDGE_BIG) },
];

export const SHORTCUTS: Shortcut[] = [
  ...elementShortcuts,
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

export function matchShortcut(e: KeyboardEvent, store: EditorStore, list = SHORTCUTS): Shortcut | undefined {
  const k = eventToKeys(e);
  return list.find((s) => s.keys.split('|').includes(k) && (!s.when || s.when(store)));
}
