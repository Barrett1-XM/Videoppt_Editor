import type { Slide } from '../../core/model/types';
import { setFooterHidden } from '../../core/commands';
import { useEditor, useEditorStore } from '../state/EditorContext';
import { dialogs } from '../state/dialogs';
import { PanelSection } from '../ui/PanelSection';

/**
 * 这一页的页码、页脚、Logo：整份演示设置过的话，这一页可以单独关掉；没设置过就给个入口。
 * 内容统一在"页码和页脚"对话框里改。
 */
export function FooterSection({ slide, first }: { slide: Slide; first: boolean }) {
  const store = useEditorStore();
  const footer = useEditor((s) => s.doc.footer);
  const open = () => dialogs.open('footer');
  const coverOff = first && !footer?.onCover;

  return (
    <PanelSection title="页码和页脚">
      {footer ? (
        <>
          <label className={'check' + (coverOff ? ' disabled' : '')}>
            <input type="checkbox" disabled={coverOff} checked={!coverOff && !slide.hideFooter}
              onChange={(e) => store.dispatch(setFooterHidden([slide.id], !e.target.checked))} />
            这一页显示页码、页脚和 Logo
          </label>
          {coverOff && <p className="hint">封面默认不显示，可以在设置里打开。</p>}
          <button type="button" className="btn small block" onClick={open}>设置页码和页脚…</button>
        </>
      ) : (
        <>
          <p className="hint">给每一页加上页码、公司名或活动名称、Logo，答辩和路演时评委翻看更方便。</p>
          <button type="button" className="btn small block" onClick={open}>添加页码和页脚…</button>
        </>
      )}
    </PanelSection>
  );
}
