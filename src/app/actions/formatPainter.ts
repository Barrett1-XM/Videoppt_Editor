import { pasteFormat } from '../../core/commands';
import { findSlide } from '../../core/model/queries';
import { copyFormat, objectIdOf, objectOfRef } from '../../core/objects';
import type { EditorStore } from '../../core/store/EditorStore';
import { formatPainter } from '../state/formatPainter';

/** 能不能从当前选择刷格式：正好选中一个自由元素 */
export function canPickFormat(store: EditorStore): boolean {
  const { doc, selectedId, selection } = store.getState();
  const slide = findSlide(doc, selectedId);
  return !!slide && selection.length === 1 && !!objectOfRef(slide, selection[0]);
}

/** 从选中的元素上刷下格式（sticky = 连着刷）。已经拿着格式刷时再按一次就收起 */
export function toggleFormatPainter(store: EditorStore, sticky = false): void {
  if (formatPainter.get() && !sticky) return formatPainter.stop();
  const { doc, selectedId, selection } = store.getState();
  const slide = findSlide(doc, selectedId);
  const o = slide && selection.length === 1 ? objectOfRef(slide, selection[0]) : undefined;
  if (o) formatPainter.pick(copyFormat(o), sticky);
}

/** 复制选中元素的格式（Ctrl + Shift + C） */
export function copyFormatOfSelection(store: EditorStore): void {
  const { doc, selectedId, selection } = store.getState();
  const slide = findSlide(doc, selectedId);
  const o = slide && selection.length === 1 ? objectOfRef(slide, selection[0]) : undefined;
  if (o) formatPainter.copy(copyFormat(o));
}

/** 把复制的格式粘贴到选中的东西上（Ctrl + Shift + V） */
export function pasteFormatToSelection(store: EditorStore): void {
  const format = formatPainter.copied();
  const { selectedId, selection } = store.getState();
  const ids = selection.map(objectIdOf).filter((x): x is string => !!x);
  if (format && selectedId && ids.length) store.dispatch(pasteFormat(selectedId, ids, format));
}

/** 把格式刷到这些元素上（效果元素刷不了，跳过）。刷过一次的格式刷按规则收起 */
export function paintFormat(store: EditorStore, refs: readonly string[]): boolean {
  const painter = formatPainter.get();
  const { selectedId } = store.getState();
  const ids = refs.map(objectIdOf).filter((x): x is string => !!x);
  if (!painter || !selectedId || !ids.length) return false;
  store.dispatch(pasteFormat(selectedId, ids, painter.format));
  formatPainter.used();
  return true;
}
