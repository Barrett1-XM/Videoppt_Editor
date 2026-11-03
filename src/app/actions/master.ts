import type { EditorStore } from '../../core/store/EditorStore';
import { MASTER_SLIDE_ID, isMasterSlideId } from '../../core/master';
import { findSlide } from '../../core/model/queries';
import { moveObjectsToMaster } from '../../core/commands';
import { selectedObjects } from '../../core/objects';
import { viewPrefs } from '../state/viewPrefs';

/**
 * 母版视图：选中母版这张虚拟页面就是在编辑母版（见 core/master）。
 * 进入时记下当前页，"关闭母版视图"时回到它。
 */
let returnTo: string | null = null;

export const inMasterView = (store: EditorStore) => isMasterSlideId(store.getState().selectedId);

export function openMasterView(store: EditorStore) {
  const { selectedId } = store.getState();
  if (isMasterSlideId(selectedId)) return;
  returnTo = selectedId;
  viewPrefs.set({ view: 'normal' });
  store.select(MASTER_SLIDE_ID);
}

export function closeMasterView(store: EditorStore) {
  const { doc, selectedId } = store.getState();
  if (!isMasterSlideId(selectedId)) return;
  const back = findSlide(doc, returnTo) && !isMasterSlideId(returnTo) ? returnTo : doc.slides[0].id;
  returnTo = null;
  store.select(back);
}

/** 把当前页上选中的元素放到母版（每一页都有） */
export function moveSelectionToMaster(store: EditorStore) {
  const { doc, selectedId, selection } = store.getState();
  const slide = findSlide(doc, selectedId);
  if (!slide || isMasterSlideId(slide.id)) return;
  const ids = selectedObjects(slide, selection).map((o) => o.id);
  if (ids.length) store.dispatch(moveObjectsToMaster(slide.id, ids));
}
