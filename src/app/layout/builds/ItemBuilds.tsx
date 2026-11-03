import type { BuildKind, Slide } from '../../../core/model/types';
import { BUILD_KINDS, createBuild } from '../../../core/builds';
import { addBuild } from '../../../core/commands';
import { useEditorStore } from '../../state/EditorContext';
import { previewBus } from '../../state/previewBus';
import { Icon } from '../../ui/Icon';
import { BuildList, KIND_ICONS } from './BuildList';

/**
 * 选中的东西的点击动画：加一项"点击出现 / 强调 / 点击消失"（加在整页序列的末尾），并列出它身上已有的项。
 * 加了"点击出现"之后，它的入场动画就不播了——它要等点击才出现。
 */
export function ItemBuilds({ slide, itemRef }: { slide: Slide; itemRef: string }) {
  const store = useEditorStore();
  const add = (kind: BuildKind) => {
    store.dispatch(addBuild(slide.id, createBuild(itemRef, kind)));
    previewBus.replay();
  };
  const hasEnter = slide.builds?.some((b) => b.ref === itemRef && b.kind === 'enter');
  return (
    <div className="item-builds">
      <div className="sub-title">点击动画</div>
      <BuildList slide={slide} only={itemRef} />
      <div className="build-add" role="group" aria-label="添加点击动画">
        {BUILD_KINDS.map((k) => (
          <button key={k.id} type="button" className="btn small" onClick={() => add(k.id)}>
            <Icon name={KIND_ICONS[k.id]} size={13} />{k.id === 'emphasis' ? '强调' : `点击${k.label}`}
          </button>
        ))}
      </div>
      {hasEnter && <p className="hint">它要等点击才出现，上面设的入场动画不再播放。</p>}
    </div>
  );
}
