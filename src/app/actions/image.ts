import type { ImageObject } from '../../core/model/types';
import type { EditorStore } from '../../core/store/EditorStore';
import { updateObject } from '../../core/commands';
import { canCrop, objectRef } from '../../core/objects';
import { imageCropping } from '../state/imageCropping';

/**
 * 进入图片的裁剪模式（双击图片、右键菜单、外观面板的"裁剪"按钮）。
 * "完整显示"的图片没法裁剪，先换成"铺满"，和 PowerPoint 一样；裁剪模式要求图片是唯一选中的。
 */
export function startImageCrop(store: EditorStore, slideId: string, image: ImageObject) {
  if (image.locked) return;
  if (!canCrop(image)) store.dispatch(updateObject(slideId, image.id, { fit: undefined }, '裁剪图片'));
  const { selection } = store.getState();
  // 组合里的图片单独选中（同时进入组合）
  if (selection.length !== 1 || selection[0] !== objectRef(image.id)) store.setSelection([objectRef(image.id)], image.group ?? null);
  imageCropping.start(image.id);
}
