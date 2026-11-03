import { hasMaster, masterSlide, pagesUsingMaster } from '../../core/master';
import { setMaster, setSlidesMasterHidden } from '../../core/commands';
import { useDocument, useEditorStore } from '../state/EditorContext';
import { dialogs } from '../state/dialogs';
import { closeMasterView, openMasterView } from '../actions/master';
import { PanelSection } from '../ui/PanelSection';
import { Icon } from '../ui/Icon';
import { BackgroundSection } from './BackgroundSection';
import { LayerSection } from './LayerSection';

/**
 * 母版视图里没选中元素时的属性面板：母版背景、哪些页在用、从 PowerPoint 导入、清空母版。
 * 插入元素用功能区（文本、形状、图片……），和编辑普通页面一样。
 */
export function MasterInspector() {
  const store = useEditorStore();
  const doc = useDocument();
  const master = masterSlide(doc);
  const using = pagesUsingMaster(doc);
  const off = doc.slides.filter((s) => s.hideMaster).map((s) => s.id);

  return (
    <div className="inspector">
      <div className="inspector-top">
        <div className="panel-head">
          <span className="panel-head-title">母版</span>
          <span className="panel-head-actions">
            <button className="btn small ghost" onClick={() => closeMasterView(store)}>关闭母版视图</button>
          </span>
        </div>
      </div>
      <PanelSection title="怎么用">
        <p className="hint">用功能区插入文字、形状、图片（比如 Logo、页眉色条、角标），它们会出现在每一页的最底层。也可以在普通视图里右键一个元素，选"放到母版"。</p>
      </PanelSection>
      <BackgroundSection slide={master} />
      <p className="hint inspector-hint">母版背景用在没有自己背景的页面上；页面自己设了背景的，以页面为准。</p>
      <PanelSection title="使用母版的页面">
        <p className="hint">{using} / {doc.slides.length} 页在用母版。</p>
        {off.length > 0 && (
          <button type="button" className="btn small block" onClick={() => store.dispatch(setSlidesMasterHidden(off, false))}>
            让全部 {doc.slides.length} 页都用母版
          </button>
        )}
      </PanelSection>
      <PanelSection title="从 PowerPoint 导入">
        <p className="hint">把公司 PPT 模板里的 Logo、色条、背景、配色和字体一次带过来。</p>
        <button type="button" className="btn small block" onClick={() => dialogs.open('brand')}><Icon name="fileImport" size={14} />导入 PowerPoint 母版…</button>
      </PanelSection>
      {master.objects && <LayerSection slide={master} />}
      {hasMaster(doc) && (
        <PanelSection title="清空">
          <button type="button" className="btn small block danger" onClick={() => store.dispatch(setMaster(undefined, '清空母版'))}>
            <Icon name="trash" size={14} />清空母版
          </button>
        </PanelSection>
      )}
    </div>
  );
}

/** 页面属性面板（设计标签）里的"母版"一节：这一页用不用母版，进入母版视图 */
export function PageMasterSection({ slideId, hideMaster }: { slideId: string; hideMaster?: boolean }) {
  const store = useEditorStore();
  const doc = useDocument();
  const open = () => openMasterView(store);
  return (
    <PanelSection title="母版">
      {hasMaster(doc) ? (
        <>
          <label className="check">
            <input type="checkbox" checked={!hideMaster} onChange={(e) => store.dispatch(setSlidesMasterHidden([slideId], !e.target.checked))} />
            这一页显示母版（Logo、色条、母版背景）
          </label>
          <button type="button" className="btn small block" onClick={open}>编辑母版…</button>
        </>
      ) : (
        <>
          <p className="hint">把 Logo、页眉色条、背景放到母版上，每一页都有，改一处全部跟着变。</p>
          <button type="button" className="btn small block" onClick={open}>编辑母版…</button>
        </>
      )}
    </PanelSection>
  );
}
