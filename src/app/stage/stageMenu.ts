import type { EditorStore } from '../../core/store/EditorStore';
import type { Slide } from '../../core/model/types';
import type { MenuEntry } from '../ui/ContextMenu';
import {
  connectSelection, deleteSelection, duplicateSelection, groupSelection, pasteObjects, reorderSelection, selectAll,
  selectionInfo, toggleLockSelection, ungroupSelection,
} from '../actions/objects';
import { clipboard } from '../state/clipboard';
import { textEditing } from '../state/textEditing';
import { chartEditing } from '../state/chartEditing';
import { startImageCrop } from '../actions/image';
import { copyFromMenu } from '../shortcuts/useClipboard';
import { moveSelectionToMaster } from '../actions/master';
import { isMasterSlideId } from '../../core/master';
import { deleteTableCols, deleteTableRows, editTableCell, insertTableCols, insertTableRows } from '../actions/table';

/**
 * 画布右键菜单的内容。菜单项和快捷键做的是同一件事（都调 actions/objects），这里只决定按当前选择显示哪些。
 */
export function stageMenu(store: EditorStore, slide: Slide, selection: readonly string[]): MenuEntry[] {
  const info = selectionInfo(slide, selection);
  const paste: MenuEntry = { label: '粘贴', icon: 'paste', kbd: 'Ctrl+V', disabled: !clipboard.has(), run: () => pasteObjects(store) };
  if (!info.count) return [paste, { label: '全选', kbd: 'Ctrl+A', run: () => selectAll(store) }];

  const objects = info.objects.length > 0;
  const single = info.count === 1 ? info.objects[0] : undefined;
  const editable = single && !single.locked && (single.kind === 'text' || single.kind === 'shape');
  const table = single && !single.locked && single.kind === 'table' ? single : null;
  const chart = single && !single.locked && single.kind === 'chart' ? single : null;
  const image = single && !single.locked && single.kind === 'image' ? single : null;
  return [
    ...(image ? [{ label: '裁剪', icon: 'crop', run: () => startImageCrop(store, slide.id, image) } as const, '-' as const] : []),
    ...(chart ? [{ label: '编辑数据', icon: 'table', kbd: 'Enter', run: () => chartEditing.open(chart.id) } as const, '-' as const] : []),
    ...(editable ? [{ label: '编辑文字', icon: 'text', kbd: 'Enter', run: () => textEditing.start(single.id) } as const, '-' as const] : []),
    ...(table ? [
      { label: '编辑单元格', icon: 'text', kbd: 'Enter', run: () => editTableCell(table) },
      { label: '在上方插入行', icon: 'rowAbove', run: () => insertTableRows(store, 'above') },
      { label: '在下方插入行', icon: 'rowBelow', run: () => insertTableRows(store, 'below') },
      { label: '在左侧插入列', icon: 'colLeft', run: () => insertTableCols(store, 'left') },
      { label: '在右侧插入列', icon: 'colRight', run: () => insertTableCols(store, 'right') },
      { label: '删除行', icon: 'rowDelete', disabled: table.cells.length < 2, run: () => deleteTableRows(store) },
      { label: '删除列', icon: 'colDelete', disabled: table.cols.length < 2, run: () => deleteTableCols(store) },
      '-',
    ] satisfies MenuEntry[] : []),
    { label: '剪切', icon: 'cut', kbd: 'Ctrl+X', disabled: !objects, run: () => copyFromMenu(store, true) },
    { label: '复制', icon: 'copy', kbd: 'Ctrl+C', disabled: !objects, run: () => copyFromMenu(store, false) },
    paste,
    { label: '创建副本', icon: 'duplicate', kbd: 'Ctrl+D', disabled: !objects, run: () => duplicateSelection(store) },
    '-',
    ...(objects ? [
      { label: '置于顶层', icon: 'bringFront', kbd: 'Ctrl+Shift+]', run: () => reorderSelection(store, 'front') },
      { label: '上移一层', kbd: 'Ctrl+]', run: () => reorderSelection(store, 'forward') },
      { label: '下移一层', kbd: 'Ctrl+[', run: () => reorderSelection(store, 'backward') },
      { label: '置于底层', icon: 'sendBack', kbd: 'Ctrl+Shift+[', run: () => reorderSelection(store, 'back') },
      '-',
    ] satisfies MenuEntry[] : []),
    ...(info.canConnect ? [{ label: '用箭头连接', icon: 'line', run: () => connectSelection(store) } as const] : []),
    ...(info.canGroup ? [{ label: '组合', icon: 'group', kbd: 'Ctrl+G', run: () => groupSelection(store) } as const] : []),
    ...(info.canUngroup ? [{ label: '取消组合', icon: 'ungroup', kbd: 'Ctrl+Shift+G', run: () => ungroupSelection(store) } as const] : []),
    ...(objects ? [{ label: info.allLocked ? '解锁' : '锁定', icon: info.allLocked ? 'unlock' : 'lock', run: () => toggleLockSelection(store) } as const] : []),
    ...(objects && !isMasterSlideId(slide.id)
      ? [{ label: '放到母版（每一页都有）', icon: 'master', run: () => moveSelectionToMaster(store) } as const] : []),
    '-',
    { label: objects ? '删除' : '隐藏', icon: objects ? 'trash' : 'eyeOff', kbd: 'Delete', danger: objects, run: () => deleteSelection(store) },
  ];
}
