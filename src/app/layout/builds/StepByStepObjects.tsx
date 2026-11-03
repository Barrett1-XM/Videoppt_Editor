import type { Slide } from '../../../core/model/types';
import { objectRef, selectedObjects } from '../../../core/objects';
import { setStepByStep } from '../../../core/commands';
import { useEditorStore } from '../../state/EditorContext';
import { previewBus } from '../../state/previewBus';
import { Icon } from '../../ui/Icon';

/** 阅读顺序：从上到下，同一行（高度差不到半个舞台单位）从左到右 */
const ROW = 0.5;

/**
 * 选中了多个自由元素时：让它们按阅读顺序逐个点出（每点一下出现一个）。
 * 入场动画要一个一个设置，所以这里只放这一个整体操作。
 */
export function StepByStepObjects({ slide, selection }: { slide: Slide; selection: readonly string[] }) {
  const store = useEditorStore();
  const objects = [...selectedObjects(slide, selection)].sort((a, b) => (Math.abs(a.y - b.y) > ROW ? b.y - a.y : a.x - b.x));
  const run = () => {
    store.dispatch(setStepByStep(slide.id, objects.map((o) => objectRef(o.id))));
    previewBus.replay();
  };
  return (
    <section className="panel-section">
      <h4 className="section-title">选中的 {objects.length} 个元素</h4>
      <button type="button" className="btn small" onClick={run}><Icon name="click" size={13} />按顺序逐个点出</button>
      <p className="hint">从上到下、从左到右，放映时每点一下出现一个。入场动画请一个一个选中后设置。</p>
    </section>
  );
}
