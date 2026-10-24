import { useSyncExternalStore } from 'react';
import type { CameraKey } from '../../core/model/types';
import type { ScreenPoint, ScreenRect } from '../../engine';

/**
 * 画布和属性面板之间的通道：画布算出来的信息（"出画检查"的结果），以及画布提供的操作
 * （当前时间、跳转、取机位、量位置和大小）。它们依赖渲染引擎，不属于文档状态，所以不放进 EditorStore。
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
  /** 停到定格画面（元素都已入场完毕的样子）并立即画出来；量位置之前先调用它 */
  freeze(): void;
  /** 页面里的东西在画面上的外接矩形（对齐、分布用；按当前画面） */
  itemRect(ref: string): ScreenRect | null;
  /** 画面上的一段位移换算成这个东西位置的变化（舞台单位） */
  itemDragDelta(ref: string, from: ScreenPoint, to: ScreenPoint): [number, number];
  /** 画面上的点在舞台平面上的位置（插入元素时放在画面中心） */
  stagePoint(p: ScreenPoint): [number, number] | null;
  /** 自由元素的实际大小（文本框的高度由内容决定，属性面板显示位置时要用） */
  objectSize(id: string): { w: number; h: number } | null;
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
