import { useSyncExternalStore } from 'react';
import type { CameraKey } from '../../core/model/types';

/**
 * 画布和属性面板之间的通道：画布算出来的信息（"出画检查"的结果），以及画布提供的操作
 * （当前时间、跳到某个时间、取某个时间的机位）。它们依赖渲染引擎，不属于文档状态，所以不放进 EditorStore。
 */
interface StageStatus {
  /** 哪一页 */
  slideId: string | null;
  /** 换了镜头后会被切出画面的元素 */
  outOfFrame: string[];
}

/** 画布提供给属性面板的操作（画布挂载时登记） */
export interface StageApi {
  /** 当前播放到这一页的第几秒（真实时间） */
  time(): number;
  /** 暂停并跳到第 t 秒 */
  seek(t: number): void;
  /** 第 t 秒时的机位（当前页） */
  cameraAt(t: number): CameraKey | null;
}

let api: StageApi | null = null;
let status: StageStatus = { slideId: null, outOfFrame: [] };
const listeners = new Set<() => void>();

export const stageStatus = {
  get: () => status,
  setOutOfFrame(slideId: string, keys: string[]) {
    if (status.slideId === slideId && status.outOfFrame.join() === keys.join()) return;
    status = { slideId, outOfFrame: keys };
    listeners.forEach((l) => l());
  },
  setApi(next: StageApi | null) { api = next; },
  api: () => api,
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
