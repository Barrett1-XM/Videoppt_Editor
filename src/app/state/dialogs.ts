/**
 * 打开对话框的通道：工具栏以外的地方（插入菜单、属性面板）也能请求 App 打开某个对话框。
 * 对话框开关只是界面状态，不属于文档，所以不放进 EditorStore。
 */
export type DialogName = 'templates' | 'add' | 'outline' | 'music' | 'export' | 'footer' | 'ai-deck' | 'ai-chart' | 'ai-settings';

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
