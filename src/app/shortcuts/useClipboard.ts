import { useEffect } from 'react';
import type { EditorStore } from '../../core/store/EditorStore';
import { createText, objectLabel } from '../../core/objects';
import { plainText } from '../../core/richtext';
import { useEditorStore } from '../state/EditorContext';
import { CLIPBOARD_MIME, clipboard } from '../state/clipboard';
import { copySelection, cutSelection, insertAtCenter, insertImageFile, pasteObjects } from '../actions/objects';
import { isTyping } from './useShortcuts';

/**
 * 复制、剪切、粘贴（Ctrl+C / X / V）。走浏览器的剪贴板事件，所以能读写系统剪贴板：
 * - 复制的元素写成自定义格式，同时写一份纯文字（能粘到别的软件里）
 * - 粘贴时依次认：本软件复制的元素 → 图片（截图、从网页复制的图）→ 纯文字（变成一个文本框）
 * 光标在输入框里时不管，交给浏览器（输入框自己的复制粘贴）。
 */
export function useClipboard(enabled = true) {
  const store = useEditorStore();
  useEffect(() => {
    if (!enabled) return;
    const write = (e: ClipboardEvent, cut: boolean) => {
      if (isTyping(e.target) || !e.clipboardData) return;
      const objects = cut ? cutSelection(store) : copySelection(store);
      if (!objects.length) return;
      e.preventDefault();
      e.clipboardData.setData(CLIPBOARD_MIME, clipboard.serialize(objects));
      e.clipboardData.setData('text/plain', objects.map((o) => ('text' in o && o.text ? plainText(o.text) : objectLabel(o))).join('\n'));
    };
    const onCopy = (e: ClipboardEvent) => write(e, false);
    const onCut = (e: ClipboardEvent) => write(e, true);
    const onPaste = (e: ClipboardEvent) => {
      if (isTyping(e.target) || !e.clipboardData) return;
      const data = e.clipboardData;
      e.preventDefault();
      const own = data.getData(CLIPBOARD_MIME);
      if (own) return pasteObjects(store, clipboard.fromSystem(own, store.getState().selectedId ?? ''));
      const image = [...data.files].find((f) => f.type.startsWith('image/'));
      if (image) return void insertImageFile(store, image);
      const text = data.getData('text/plain').trim();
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
