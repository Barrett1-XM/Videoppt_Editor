import { useEffect, useState } from 'react';
import { masterSlide, pagesUsingMaster } from '../../core/master';
import { useDocument, useEditorStore } from '../state/EditorContext';
import { useThumbnails, renderThumbnail } from '../thumbnails/useThumbnails';
import { closeMasterView } from '../actions/master';
import { Icon } from '../ui/Icon';

/** 母版视图左栏里预览几页套上母版的样子 */
const PREVIEW_PAGES = 4;

/**
 * 母版视图的左栏：母版本身的缩略图、它的用法，以及几页套上母版之后的样子（改母版时跟着变）。
 */
export function MasterPanel() {
  const store = useEditorStore();
  const doc = useDocument();
  const thumbs = useThumbnails(doc);
  const [own, setOwn] = useState<string | null>(null);
  const master = masterSlide(doc);
  useEffect(() => {
    let alive = true;
    renderThumbnail(doc, master).then((u) => alive && setOwn(u), () => {});
    return () => { alive = false; };
  }, [doc, master]);
  const using = doc.slides.filter((s) => !s.hideMaster);

  return (
    <aside className="scenes master-panel" aria-label="母版">
      <div className="panel-head">
        <span className="panel-head-title">母版</span>
        <span className="panel-head-meta">{pagesUsingMaster(doc)} / {doc.slides.length} 页在用</span>
      </div>
      <div className="scene-list">
        <div className="scene-card on" aria-current="true">
          <span className="scene-num"><Icon name="master" size={12} /></span>
          <div className="scene-body">
            <div className="thumb">{own ? <img src={own} alt="" /> : <div className="thumb-empty" />}</div>
            <div className="scene-meta"><span className="scene-name">母版</span></div>
          </div>
        </div>
        <div className="master-help">
          <p>放在母版上的 Logo、色条、角标、背景，每一页都有，改一处全部跟着变。</p>
          <ul>
            <li>母版元素在每一页的最底层，页面上的内容盖在它上面。</li>
            <li>普通视图里点不到母版元素，免得误拖；回到这里改。</li>
            <li>某一页不想要：在那一页的"设计 → 母版"里关掉。</li>
          </ul>
        </div>
        {using.length > 0 && <p className="master-preview-title">页面效果</p>}
        {using.slice(0, PREVIEW_PAGES).map((s) => (
          <div key={s.id} className="master-preview">
            <div className="thumb">{thumbs[s.id] ? <img src={thumbs[s.id]} alt="" /> : <div className="thumb-empty" />}</div>
          </div>
        ))}
      </div>
      <div className="panel-foot">
        <button className="btn primary block" onClick={() => closeMasterView(store)}><Icon name="close" size={14} />关闭母版视图</button>
      </div>
    </aside>
  );
}
