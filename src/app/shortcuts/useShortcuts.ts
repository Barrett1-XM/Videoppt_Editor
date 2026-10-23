import { useEffect, useRef } from 'react';
import { useEditorStore } from '../state/EditorContext';
import { matchShortcut, type UiActions } from './keymap';

const isTyping = (el: EventTarget | null) =>
  el instanceof HTMLElement && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName));

export function useShortcuts(ui: UiActions, enabled = true) {
  const store = useEditorStore();
  const uiRef = useRef(ui);
  uiRef.current = ui;
  useEffect(() => {
    if (!enabled) return;
    const onKey = (e: KeyboardEvent) => {
      const sc = matchShortcut(e, store);
      if (!sc) return;
      if (isTyping(e.target) && !sc.inInputs) return;
      // 输入框里的撤销交给全局历史，而不是浏览器自带的输入框撤销
      e.preventDefault();
      sc.run(store, uiRef.current);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [store, enabled]);
}
