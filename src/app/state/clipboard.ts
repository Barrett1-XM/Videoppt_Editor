import type { SlideObject } from '../../core/model/types';
import { cloneObjects } from '../../core/objects/factory';
import { normalizeObjects } from '../../core/objects/normalize';

/**
 * 自由元素的剪贴板。复制时同时写进系统剪贴板（自定义格式 + 纯文本），所以能在浏览器的不同标签页之间粘贴；
 * 右键菜单里的"复制/粘贴"拿不到系统剪贴板事件，就用这里记住的内容。
 */
export const CLIPBOARD_MIME = 'application/x-vppt-objects';

/** 连续粘贴到同一页时每次错开一点，免得叠在一起看不出来 */
const PASTE_STEP = 0.25;

let stored: { objects: SlideObject[]; slideId: string } | null = null;
let pasteCount = 0;

export const clipboard = {
  /** 记住复制的元素（深拷贝，之后原件怎么改都不影响） */
  set(objects: readonly SlideObject[], slideId: string) {
    stored = { objects: structuredClone([...objects]), slideId };
    pasteCount = 0;
  },
  has: () => !!stored?.objects.length,
  /** 要粘贴的副本（新 id）。粘回原来那一页时错开一点，粘到别的页保持原位置 */
  take(slideId: string): SlideObject[] {
    if (!stored) return [];
    const k = stored.slideId === slideId ? ++pasteCount : 0;
    return cloneObjects(stored.objects, [k * PASTE_STEP, -k * PASTE_STEP]);
  },
  /** 写进系统剪贴板的内容（自定义格式） */
  serialize(objects: readonly SlideObject[]): string {
    return JSON.stringify({ objects });
  },
  /**
   * 从系统剪贴板读到的自定义格式内容，返回要粘贴的副本。就是这里最近复制的那一份时，
   * 和菜单里的粘贴一样错开摆放；来自别的标签页时保持原位置。不合法时返回空数组。
   */
  fromSystem(text: string, slideId: string): SlideObject[] {
    if (stored && text === this.serialize(stored.objects)) return this.take(slideId);
    try {
      const raw = JSON.parse(text) as { objects?: unknown };
      return cloneObjects(normalizeObjects(raw.objects) ?? [], [0, 0]);
    } catch {
      return [];
    }
  },
};
