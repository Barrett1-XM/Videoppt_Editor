import type { Slide } from '../../../core/model/types';
import { ALIGN_MODES, type AlignMode, type DistributeAxis } from '../../../core/objects';
import { useEditorStore } from '../../state/EditorContext';
import {
  alignSelection, distributeSelection, groupSelection, reorderSelection, selectionInfo, toggleLockSelection, ungroupSelection,
} from '../../actions/objects';
import { PanelSection } from '../../ui/PanelSection';
import { Icon, type IconName } from '../../ui/Icon';

const ALIGN_ICONS: Record<AlignMode, IconName> = {
  left: 'alignLeft', hcenter: 'alignCenterH', right: 'alignRight', top: 'alignTop', vcenter: 'alignMiddle', bottom: 'alignBottom',
};

const DISTRIBUTE: readonly { axis: DistributeAxis; icon: IconName; label: string }[] = [
  { axis: 'horizontal', icon: 'distributeH', label: '横向等距分布' },
  { axis: 'vertical', icon: 'distributeV', label: '纵向等距分布' },
];

/**
 * 排列：对齐（选中一个时对齐到页面）、等距分布（至少三个）、叠放顺序、组合、锁定。
 * 和右键菜单、快捷键调同一套操作。
 */
export function ArrangeSection({ slide, selection }: { slide: Slide; selection: readonly string[] }) {
  const store = useEditorStore();
  const info = selectionInfo(slide, selection);
  const tool = (icon: IconName, label: string, run: () => void, disabled = false) => (
    <button key={label} type="button" className="icon-btn sm" title={label} aria-label={label} disabled={disabled} onClick={run}>
      <Icon name={icon} size={16} />
    </button>
  );

  return (
    <PanelSection title="排列">
      <div className="tool-row wrap">
        <div className="seg" role="group" aria-label={info.count > 1 ? '对齐' : '对齐到页面'}>
          {ALIGN_MODES.map((m) => tool(ALIGN_ICONS[m.id], (info.count > 1 ? '' : '对齐到页面：') + m.label, () => alignSelection(store, m.id)))}
        </div>
        <div className="seg" role="group" aria-label="分布">
          {DISTRIBUTE.map((d) => tool(d.icon, d.label + '（选中三个及以上）', () => distributeSelection(store, d.axis), info.count < 3))}
        </div>
      </div>
      {info.objects.length > 0 && (
        <div className="tool-row wrap">
          <div className="seg" role="group" aria-label="叠放顺序">
            {tool('bringFront', '置于顶层（Ctrl+Shift+]）', () => reorderSelection(store, 'front'))}
            {tool('layerUp', '上移一层（Ctrl+]）', () => reorderSelection(store, 'forward'))}
            {tool('layerDown', '下移一层（Ctrl+[）', () => reorderSelection(store, 'backward'))}
            {tool('sendBack', '置于底层（Ctrl+Shift+[）', () => reorderSelection(store, 'back'))}
          </div>
          <div className="seg" role="group" aria-label="组合和锁定">
            {info.canUngroup
              ? tool('ungroup', '取消组合（Ctrl+Shift+G）', () => ungroupSelection(store))
              : tool('group', '组合（Ctrl+G）', () => groupSelection(store), !info.canGroup)}
            {tool(info.allLocked ? 'unlock' : 'lock', info.allLocked ? '解锁' : '锁定（不能拖动、改大小）', () => toggleLockSelection(store))}
          </div>
        </div>
      )}
    </PanelSection>
  );
}
