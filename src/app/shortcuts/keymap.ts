import type { EditorStore } from '../../core/store/EditorStore';
import { duplicateSlide, moveSlide, removeSlide } from '../../core/commands';
import { findSlide, indexOfSlide } from '../../core/model/queries';
import { selectedObjects } from '../../core/objects';
import {
  deleteSelection, duplicateSelection, groupSelection, nudgeSelection, reorderSelection, selectAll, ungroupSelection,
} from '../actions/objects';
import { holdsText, setTextAlign, showsText, stepFontSize, textTargets, toggleTextFlag } from '../actions/textFormat';
import { textEditing } from '../state/textEditing';
import { tableSelection } from '../state/tableSelection';
import { chartEditing } from '../state/chartEditing';
import { imageCropping } from '../state/imageCropping';
import type { PresentMode } from '../layout/PresentButton';
import { clearSelectedCells, editTableCell, hasCellSelection } from '../actions/table';
import { canPickFormat, copyFormatOfSelection, pasteFormatToSelection } from '../actions/formatPainter';
import { formatPainter } from '../state/formatPainter';
import { viewPrefs } from '../state/viewPrefs';

/**
 * 快捷键表。所有快捷键集中在这里，方便以后做"快捷键设置"和帮助面板；按 PowerPoint / WPS 的习惯设置。
 * keys 写法：mod = Ctrl（Windows）/ ⌘（Mac）；多个写法用 | 分隔（按住 Shift 时 ] 会变成 }，两种都写上）。
 * 同一个键可以有多条：按顺序取第一条 when 成立的（例如选中东西时方向键移动它，否则切换页面）。
 * 复制、剪切、粘贴不在这里：它们要读写系统剪贴板，见 useClipboard。
 */
export interface UiActions {
  present(mode?: PresentMode): void;
  saveProject(): void;
  /** 打开"快捷键一览" */
  showShortcuts(): void;
  /** 打开查找（replace = 打开替换） */
  find(replace: boolean): void;
}

/** 快捷键一览里的分组 */
export type ShortcutGroup = '常用' | '页面' | '放映' | '视图' | '选中元素时' | '文字格式';
export const SHORTCUT_GROUPS: readonly ShortcutGroup[] = ['常用', '页面', '放映', '视图', '选中元素时', '文字格式'];

export interface Shortcut {
  keys: string;
  label: string;
  group: ShortcutGroup;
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
const currentSlide = (store: EditorStore) => {
  const s = store.getState();
  return findSlide(s.doc, s.selectedId) ?? s.doc.slides[0];
};

/** 方向键微调的步长（舞台单位，画面宽约 11.2）：一下约 9 像素，按住 Shift 约 43 像素 */
const NUDGE = 0.05;
const NUDGE_BIG = 0.25;

const hasSelection = (store: EditorStore) => store.getState().selection.length > 0;
const hasObjects = (store: EditorStore) => selectedObjects(currentSlide(store), store.getState().selection).length > 0;
const hasText = (store: EditorStore) => textTargets(currentSlide(store), store.getState().selection).some(showsText);
/** 只选中了一个能打字的元素（文本框、形状、表格） */
const singleTextHolder = (store: EditorStore) => {
  const objects = selectedObjects(currentSlide(store), store.getState().selection);
  const o = objects.length === 1 && store.getState().selection.length === 1 ? objects[0] : undefined;
  return o && !o.locked && holdsText(o) ? o : undefined;
};

/** 只选中了一个（没锁定的）图表 */
const singleChart = (store: EditorStore) => {
  const objects = selectedObjects(currentSlide(store), store.getState().selection);
  const o = objects.length === 1 && store.getState().selection.length === 1 ? objects[0] : undefined;
  return o && !o.locked && o.kind === 'chart' ? o : undefined;
};

/** 开始编辑：表格编辑选中的那一格（没选时左上角那一格） */
const editText = (o: NonNullable<ReturnType<typeof singleTextHolder>>) => (o.kind === 'table' ? editTableCell(o) : textEditing.start(o.id));

const nudgeKeys: Omit<Shortcut, 'group'>[] = (
  [['left', -1, 0], ['right', 1, 0], ['up', 0, 1], ['down', 0, -1]] as const
).flatMap(([dir, x, y]) => [
  { keys: `arrow${dir}`, label: '微调位置', when: hasSelection, run: (s: EditorStore) => nudgeSelection(s, x * NUDGE, y * NUDGE) },
  { keys: `shift+arrow${dir}`, label: '微调位置（大步）', when: hasSelection, run: (s: EditorStore) => nudgeSelection(s, x * NUDGE_BIG, y * NUDGE_BIG) },
]);

/** 选中了页面里的东西时生效 */
const selectionShortcuts: Omit<Shortcut, 'group'>[] = [
  // 裁剪图片时 Esc、Enter 都是"完成裁剪"（裁剪是直接改的，随时可以撤销）
  { keys: 'escape|enter', label: '完成裁剪', when: () => !!imageCropping.get(), run: () => imageCropping.stop() },
  // 在组合里时 Esc 先退出组合（重新选中整组），再按一次才取消选择
  { keys: 'escape', label: '退出组合', when: (s) => !!s.getState().openGroup, run: (s) => s.setSelection(s.getState().selection) },
  // 表格里选中了几格时，Esc 先取消它们，Delete 清空它们（而不是删掉整个表格）
  { keys: 'escape', label: '取消选中的格子', when: hasCellSelection, run: () => tableSelection.clear() },
  { keys: 'escape', label: '取消选择', when: hasSelection, run: (s) => s.setSelection([]) },
  { keys: 'delete|backspace', label: '清空选中的格子', when: hasCellSelection, run: clearSelectedCells },
  { keys: 'delete|backspace', label: '删除选中的东西', when: hasSelection, run: deleteSelection },
  ...nudgeKeys,
  { keys: 'enter|f2', label: '编辑文字', when: (s) => !!singleTextHolder(s), run: (s) => editText(singleTextHolder(s)!) },
  { keys: 'enter|f2', label: '编辑图表数据', when: (s) => !!singleChart(s), run: (s) => chartEditing.open(singleChart(s)!.id) },
  { keys: 'mod+d', label: '创建副本', when: hasObjects, run: duplicateSelection },
  { keys: 'mod+g', label: '组合', when: hasObjects, run: groupSelection },
  { keys: 'mod+shift+g', label: '取消组合', when: hasObjects, run: ungroupSelection },
  { keys: 'mod+shift+c', label: '复制格式', when: (s) => canPickFormat(s), run: copyFormatOfSelection },
  { keys: 'mod+shift+v', label: '粘贴格式', when: (s) => hasObjects(s) && !!formatPainter.copied(), run: pasteFormatToSelection },
  { keys: 'mod+]', label: '上移一层', when: hasObjects, run: (s) => reorderSelection(s, 'forward') },
  { keys: 'mod+[', label: '下移一层', when: hasObjects, run: (s) => reorderSelection(s, 'backward') },
  { keys: 'mod+shift+]|mod+shift+}', label: '置于顶层', when: hasObjects, run: (s) => reorderSelection(s, 'front') },
  { keys: 'mod+shift+[|mod+shift+{', label: '置于底层', when: hasObjects, run: (s) => reorderSelection(s, 'back') },
];

/** 文字格式：选中文本框、带字的形状时生效，直接打字时也生效 */
const textShortcuts: Omit<Shortcut, 'group'>[] = [
  { keys: 'mod+b', label: '加粗', inInputs: true, when: hasText, run: (s) => toggleTextFlag(s, 'bold') },
  { keys: 'mod+i', label: '斜体', inInputs: true, when: hasText, run: (s) => toggleTextFlag(s, 'italic') },
  { keys: 'mod+u', label: '下划线', inInputs: true, when: hasText, run: (s) => toggleTextFlag(s, 'underline') },
  { keys: 'mod+l', label: '左对齐', inInputs: true, when: hasText, run: (s) => setTextAlign(s, 'left') },
  { keys: 'mod+e', label: '居中', inInputs: true, when: hasText, run: (s) => setTextAlign(s, 'center') },
  { keys: 'mod+r', label: '右对齐', inInputs: true, when: hasText, run: (s) => setTextAlign(s, 'right') },
  { keys: 'mod+shift+>|mod+shift+.', label: '增大字号', inInputs: true, when: hasText, run: (s) => stepFontSize(s, 1) },
  { keys: 'mod+shift+<|mod+shift+,', label: '减小字号', inInputs: true, when: hasText, run: (s) => stepFontSize(s, -1) },
];

const generalShortcuts: Omit<Shortcut, 'group'>[] = [
  { keys: 'mod+z', label: '撤销', inInputs: true, run: (s) => s.undo() },
  { keys: 'mod+shift+z|mod+y', label: '重做', inInputs: true, run: (s) => s.redo() },
  { keys: 'mod+s', label: '保存工程文件', inInputs: true, run: (_s, ui) => ui.saveProject() },
  { keys: 'mod+a', label: '全选', run: selectAll },
  { keys: '?|shift+?', label: '快捷键一览', run: (_s, ui) => ui.showShortcuts() },
  { keys: 'mod+f', label: '查找', inInputs: true, run: (_s, ui) => ui.find(false) },
  { keys: 'mod+h', label: '替换', inInputs: true, run: (_s, ui) => ui.find(true) },
];

/** 画布的缩放和辅助线 */
const viewShortcuts: Omit<Shortcut, 'group'>[] = [
  { keys: 'mod+=|mod++|mod+shift++', label: '放大画布', run: () => viewPrefs.zoomStep(1) },
  { keys: 'mod+-', label: '缩小画布', run: () => viewPrefs.zoomStep(-1) },
  { keys: 'mod+0', label: '适应窗口', run: () => viewPrefs.set({ zoom: 1 }) },
  { keys: 'shift+f9', label: '显示 / 隐藏网格', run: () => viewPrefs.toggle('grid') },
  { keys: 'alt+f9', label: '显示 / 隐藏参考线', run: () => viewPrefs.toggle('guides') },
];

const showShortcuts: Omit<Shortcut, 'group'>[] = [
  { keys: 'f5|mod+enter', label: '从当前页放映', inInputs: true, run: (_s, ui) => ui.present('current') },
  { keys: 'shift+f5', label: '从头放映', inInputs: true, run: (_s, ui) => ui.present('start') },
  { keys: 'alt+f5', label: '演讲者视图', inInputs: true, run: (_s, ui) => ui.present('console') },
];

/** 没选中页面里的东西时，作用在当前页上 */
const slideShortcuts: Omit<Shortcut, 'group'>[] = [
  { keys: 'mod+d', label: '复制当前页', run: (s) => { const id = s.getState().selectedId; if (id) s.dispatch(duplicateSlide(id)); } },
  { keys: 'mod+shift+d', label: '复制当前页，用平滑切换进入', run: (s) => { const id = s.getState().selectedId; if (id) s.dispatch(duplicateSlide(id, { morph: true })); } },
  { keys: 'delete|backspace', label: '删除当前页', run: (s) => { const id = s.getState().selectedId; if (id) s.dispatch(removeSlide(id)); } },
  { keys: 'arrowup', label: '上一页', run: (s) => selectAt(s, selectedIndex(s) - 1) },
  { keys: 'arrowdown', label: '下一页', run: (s) => selectAt(s, selectedIndex(s) + 1) },
  { keys: 'alt+arrowup', label: '当前页上移', run: (s) => { const id = s.getState().selectedId; if (id) s.dispatch(moveSlide(id, selectedIndex(s) - 1)); } },
  { keys: 'alt+arrowdown', label: '当前页下移', run: (s) => { const id = s.getState().selectedId; if (id) s.dispatch(moveSlide(id, selectedIndex(s) + 1)); } },
];

const inGroup = (group: ShortcutGroup, list: Omit<Shortcut, 'group'>[]): Shortcut[] => list.map((s) => ({ ...s, group }));

/** 顺序就是匹配的优先级：选中元素时的快捷键在前（同一个键选中东西时作用在东西上，否则作用在页面上） */
export const SHORTCUTS: Shortcut[] = [
  // 拿着格式刷时 Esc 先收起格式刷
  { keys: 'escape', label: '收起格式刷', group: '常用', when: () => !!formatPainter.get(), run: () => formatPainter.stop() },
  ...inGroup('选中元素时', selectionShortcuts),
  ...inGroup('文字格式', textShortcuts),
  ...inGroup('常用', generalShortcuts),
  ...inGroup('放映', showShortcuts),
  ...inGroup('视图', viewShortcuts),
  ...inGroup('页面', slideShortcuts),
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
