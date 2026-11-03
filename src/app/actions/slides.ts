import {
  addSection, duplicateSlides, moveSection, removeSection, removeSectionWithSlides, removeSlides, setSlidesHidden,
} from '../../core/commands';
import { sectionOfSlide, sectionRanges } from '../../core/sections';
import type { EditorStore } from '../../core/store/EditorStore';
import type { MenuEntry } from '../ui/ContextMenu';

/**
 * 页面列表和页面浏览共用的页面操作：右键菜单、新增节（新增后马上进入改名）。
 * 所有修改都是命令，可以撤销。
 */

type RenameListener = (sectionId: string) => void;
const renameListeners = new Set<RenameListener>();
/** 新加的节，标题行还没渲染出来：等它挂上以后自己来取 */
let pendingRename: string | null = null;

/** 请求让某一节的标题进入改名状态（新增节以后马上改名） */
export const sectionRename = {
  request(id: string) {
    pendingRename = id;
    renameListeners.forEach((l) => l(id));
  },
  /** 标题行挂上或收到请求时调用：是这一节就取走请求，返回 true */
  take(id: string): boolean {
    if (pendingRename !== id) return false;
    pendingRename = null;
    return true;
  },
  subscribe(fn: RenameListener) {
    renameListeners.add(fn);
    return () => { renameListeners.delete(fn); };
  },
};

/** 从这一页开始新的一节，然后让它进入改名状态 */
export function startSectionAt(store: EditorStore, slideId: string): void {
  store.dispatch(addSection(slideId, '未命名节'));
  const doc = store.getState().doc;
  const created = doc.sections?.find((s) => s.start === slideId);
  if (created) sectionRename.request(created.id);
}

/** 这几页的右键菜单（ids 按页面顺序；第一页是右键点到的那一页） */
export function slidesMenu(store: EditorStore, ids: readonly string[], o: { present?: (index: number) => void } = {}): MenuEntry[] {
  const { doc } = store.getState();
  const slides = doc.slides.filter((s) => ids.includes(s.id));
  if (!slides.length) return [];
  const first = slides[0];
  const allHidden = slides.every((s) => s.hidden);
  const many = slides.length > 1;
  const startsSection = doc.sections?.some((s) => s.start === first.id && s.start !== doc.slides[0].id);
  return [
    ...(o.present ? [{ label: '从这一页放映', icon: 'play', run: () => o.present!(doc.slides.indexOf(first)) } as const, '-' as const] : []),
    { label: many ? `复制这 ${slides.length} 页` : '复制页面', icon: 'copy', run: () => store.dispatch(duplicateSlides(ids)) },
    { label: allHidden ? '取消隐藏' : '隐藏页面', icon: allHidden ? 'eye' : 'eyeOff', run: () => store.dispatch(setSlidesHidden(ids, !allHidden)) },
    '-',
    { label: '从这一页开始新的一节', icon: 'insert', disabled: !!startsSection, run: () => startSectionAt(store, first.id) },
    '-',
    { label: many ? `删除这 ${slides.length} 页` : '删除页面', icon: 'trash', danger: true, disabled: slides.length >= doc.slides.length, run: () => store.dispatch(removeSlides(ids)) },
  ];
}

/** 一节的菜单：改名、上移、下移、删除节（页面保留）、删除节和页面 */
export function sectionMenu(store: EditorStore, sectionId: string): MenuEntry[] {
  const { doc } = store.getState();
  const ranges = sectionRanges(doc);
  const i = ranges.findIndex((r) => r.section.id === sectionId);
  if (i < 0) return [];
  const r = ranges[i];
  const count = r.to - r.from;
  return [
    { label: '重命名', icon: 'edit', run: () => sectionRename.request(sectionId) },
    { label: '节上移', icon: 'arrowUp', disabled: i === 0, run: () => store.dispatch(moveSection(sectionId, -1)) },
    { label: '节下移', icon: 'arrowDown', disabled: i === ranges.length - 1, run: () => store.dispatch(moveSection(sectionId, 1)) },
    '-',
    { label: '删除节（保留页面）', icon: 'close', run: () => store.dispatch(removeSection(sectionId)) },
    { label: `删除节和其中的 ${count} 页`, icon: 'trash', danger: true, disabled: count >= doc.slides.length, run: () => store.dispatch(removeSectionWithSlides(sectionId)) },
  ];
}

/** 当前页所在的节（状态栏显示） */
export const currentSectionName = (store: EditorStore) => {
  const { doc, selectedId } = store.getState();
  return selectedId ? sectionOfSlide(doc, selectedId)?.section.name ?? null : null;
};
