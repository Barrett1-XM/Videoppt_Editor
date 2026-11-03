import { useState } from 'react';
import type { Slide } from '../../../core/model/types';
import { activeBuilds, autoBuildsEnd, clickCount, listItemRefs } from '../../../core/builds';
import { clearBuilds, setStepByStep } from '../../../core/commands';
import { resolvePace } from '../../../core/motion';
import { holdTime } from '../../../engine';
import { useDocument, useEditorStore } from '../../state/EditorContext';
import { previewBus } from '../../state/previewBus';
import { Icon } from '../../ui/Icon';
import { PanelSection } from '../../ui/PanelSection';
import { BuildList } from './BuildList';

/**
 * 动画窗格：这一页的点击动画，按放映顺序排好。放映时每点一下（空格、→、翻页笔）播一步，
 * 这一页的都播完了才翻到下一页。列表页可以一键"逐条点出"。
 */
export function BuildsSection({ slide }: { slide: Slide }) {
  const store = useEditorStore();
  const doc = useDocument();
  const [dim, setDim] = useState(false);
  const builds = activeBuilds(slide);
  const clicks = clickCount(builds);
  const listRefs = listItemRefs(slide);
  // 预览和导出视频是自动点击的：这一页的时长放不下时会加快点击
  const tight = builds.length > 0 && autoBuildsEnd(builds, Infinity) > holdTime(slide.duration) * resolvePace(doc.theme.pace);

  const stepByStep = () => {
    store.dispatch(setStepByStep(slide.id, listRefs, { dimPrevious: dim }));
    previewBus.replay();
  };

  return (
    <PanelSection title="点击动画" badge={clicks ? `点 ${clicks} 下` : undefined}>
      {slide.builds?.length ? (
        <>
          <BuildList slide={slide} />
          <div className="build-toolbar">
            <button type="button" className="btn small" onClick={() => previewBus.replay()}><Icon name="play" size={12} />预览</button>
            <span className="spacer" />
            <button type="button" className="btn small ghost" onClick={() => store.dispatch(clearBuilds(slide.id))}>清空</button>
          </div>
          {tight && <p className="hint">这一页的时长放不下全部点击动画，预览和导出视频时会加快点击。放映时不受影响，或者把"时长"调长一些。</p>}
        </>
      ) : (
        <p className="hint">放映时点一下出现一样东西，适合边讲边展开。选中画面里的东西，在这里的"添加点击动画"里设置；列表页可以一键逐条点出。</p>
      )}
      {listRefs.length > 1 && (
        <div className="build-steps">
          <button type="button" className="btn small" onClick={stepByStep} title="每点一下出现一条，原来设在这些条目上的点击动画会被替换">
            <Icon name="click" size={13} />逐条点出（{listRefs.length} 条）
          </button>
          <label className="check">
            <input type="checkbox" checked={dim} onChange={(e) => setDim(e.target.checked)} />
            讲到下一条时，上一条变暗
          </label>
        </div>
      )}
    </PanelSection>
  );
}
