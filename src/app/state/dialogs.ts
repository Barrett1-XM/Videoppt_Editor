/**
 * 打开对话框的通道：功能区、标题栏、属性面板、状态栏都通过它请求 App 打开某个对话框。
 * 对话框开关只是界面状态，不属于文档，所以不放进 EditorStore。
 */
export type DialogName =
  | 'new' | 'templates' | 'add' | 'outline' | 'import' | 'stagify' | 'music' | 'export' | 'footer' | 'shortcuts'
  | 'ai-deck' | 'ai-chart' | 'ai-settings' | 'brand' | 'save-template';

type Listener = (name: DialogName) => void;
const listeners = new Set<Listener>();

export const dialogs = {
  open(name: DialogName) {
    listeners.forEach((l) => l(name));
  },
  onOpen(fn: Listener) {
    listeners.add(fn);
    return () => { listeners.delete(fn); };
  },
};
