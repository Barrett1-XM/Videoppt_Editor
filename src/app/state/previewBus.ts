/**
 * 界面各处请求"重新播放当前页"的通道。例如在属性面板换了入场动画，画布就从头播一遍给用户看。
 * 只是界面上的一次性通知，不属于文档状态，所以不放进 EditorStore。
 */
type Listener = () => void;
const listeners = new Set<Listener>();

export const previewBus = {
  /** 请求画布从头播放当前页 */
  replay() {
    listeners.forEach((l) => l());
  },
  onReplay(fn: Listener) {
    listeners.add(fn);
    return () => { listeners.delete(fn); };
  },
};
