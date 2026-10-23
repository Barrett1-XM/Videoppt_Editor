import { useSyncExternalStore } from 'react';

/**
 * 画布算出来、给属性面板看的信息（目前是"出画检查"的结果）。
 * 它依赖渲染引擎才能算，不属于文档状态，所以不放进 EditorStore。
 */
interface StageStatus {
  /** 哪一页 */
  slideId: string | null;
  /** 换了镜头后会被切出画面的元素 */
  outOfFrame: string[];
}

let status: StageStatus = { slideId: null, outOfFrame: [] };
const listeners = new Set<() => void>();

export const stageStatus = {
  get: () => status,
  setOutOfFrame(slideId: string, keys: string[]) {
    if (status.slideId === slideId && status.outOfFrame.join() === keys.join()) return;
    status = { slideId, outOfFrame: keys };
    listeners.forEach((l) => l());
  },
  subscribe(fn: () => void) {
    listeners.add(fn);
    return () => { listeners.delete(fn); };
  },
};

/** 某一页的出画元素（不是这一页的结果时返回空） */
export function useOutOfFrame(slideId: string): string[] {
  const s = useSyncExternalStore(stageStatus.subscribe, stageStatus.get);
  return s.slideId === slideId ? s.outOfFrame : [];
}
