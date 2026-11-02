import { useEffect } from 'react';
import type { EditorStore } from '../../core/store/EditorStore';
import type { SlideObject } from '../../core/model/types';
import { updateObject } from '../../core/commands';
import { createText, looksLikeGrid, objectLabel, parseGrid, pasteGrid, tableFromGrid, tableToText } from '../../core/objects';
import { plainText } from '../../core/richtext';
import { useEditorStore } from '../state/EditorContext';
import { CLIPBOARD_MIME, clipboard } from '../state/clipboard';
import { copySelection, cutSelection, insertAtCenter, insertImageFile, pasteObjects } from '../actions/objects';
import { isTyping } from './useShortcuts';
import { clearSelectedCells, hasCellSelection, tableTarget } from '../actions/table';

/** 元素写进系统剪贴板的纯文字（粘到别的软件里）：文字原样，表格按 Tab 和换行排好（Excel 能还原），其他写名字 */
const plainOf = (o: SlideObject) => (o.kind === 'table' ? tableToText(o) : 'text' in o && o.text ? plainText(o.text) : objectLabel(o));

/**
 * 复制、剪切、粘贴（Ctrl+C / X / V）。走浏览器的剪贴板事件，所以能读写系统剪贴板：
 * - 复制的元素写成自定义格式，同时写一份纯文字（能粘到别的软件里）
 * - 粘贴时依次认：本软件复制的元素 → 图片（截图、从网页复制的图）→ 表格数据（从 Excel、WPS 表格复制的，变成表格）
 *   → 纯文字（变成一个文本框）
 * - 表格里选中了几格时，复制、剪切的是这几格的文字（Tab 和换行分隔），粘贴从第一格开始铺开
 * 光标在输入框里时不管，交给浏览器（输入框自己的复制粘贴）。
 */
export function useClipboard(enabled = true) {
  const store = useEditorStore();
  useEffect(() => {
    if (!enabled) return;
    const write = (e: ClipboardEvent, cut: boolean) => {
      if (isTyping(e.target) || !e.clipboardData) return;
      const cells = hasCellSelection(store) ? tableTarget(store) : null;
      if (cells?.range) {
        e.preventDefault();
        e.clipboardData.setData('text/plain', tableToText(cells.table, cells.range));
        if (cut) clearSelectedCells(store);
        return;
      }
      const objects = cut ? cutSelection(store) : copySelection(store);
      if (!objects.length) return;
      e.preventDefault();
      e.clipboardData.setData(CLIPBOARD_MIME, clipboard.serialize(objects));
      e.clipboardData.setData('text/plain', objects.map(plainOf).join('\n'));
    };
    const onCopy = (e: ClipboardEvent) => write(e, false);
    const onCut = (e: ClipboardEvent) => write(e, true);
    const onPaste = (e: ClipboardEvent) => {
      if (isTyping(e.target) || !e.clipboardData) return;
      const data = e.clipboardData;
      e.preventDefault();
      const cells = hasCellSelection(store) ? tableTarget(store) : null;
      const pasted = data.getData('text/plain');
      if (cells?.range && pasted) {
        const t = pasteGrid(cells.table, cells.range.r0, cells.range.c0, parseGrid(pasted));
        return store.dispatch(updateObject(cells.slide.id, t.id, { cols: t.cols, rows: t.rows, cells: t.cells }, '粘贴到表格'));
      }
      const own = data.getData(CLIPBOARD_MIME);
      if (own) return pasteObjects(store, clipboard.fromSystem(own, store.getState().selectedId ?? ''));
      const image = [...data.files].find((f) => f.type.startsWith('image/'));
      if (image) return void insertImageFile(store, image);
      const text = pasted.trim();
      if (text && looksLikeGrid(text)) return insertAtCenter(store, [tableFromGrid(parseGrid(pasted))], '粘贴表格');
      if (text) return insertAtCenter(store, [createText('body', text)], '粘贴文字');
      pasteObjects(store);
    };
    document.addEventListener('copy', onCopy);
    document.addEventListener('cut', onCut);
    document.addEventListener('paste', onPaste);
    return () => {
      document.removeEventListener('copy', onCopy);
      document.removeEventListener('cut', onCut);
      document.removeEventListener('paste', onPaste);
    };
  }, [store, enabled]);
}

/**
 * 菜单里的"复制""剪切"：借浏览器的复制命令触发上面的剪贴板事件，这样也会写进系统剪贴板，
 * 之后按 Ctrl+V 或在别的标签页粘贴都能拿到。浏览器不允许时退回只记在本页。
 */
export function copyFromMenu(store: EditorStore, cut: boolean) {
  let ok = false;
  try { ok = document.execCommand(cut ? 'cut' : 'copy'); } catch { /* 不支持时退回 */ }
  if (!ok) (cut ? cutSelection : copySelection)(store);
}
