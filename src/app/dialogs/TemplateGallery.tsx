import { useEffect, useState } from 'react';
import { TEMPLATE_CATEGORIES, TemplateCatalog, presentationFromTemplate, type TemplateCategory, type TemplateDef } from '../../core/templates';
import { findBuiltinTrack } from '../../core/music/catalog';
import { resolveLook } from '../../core/looks';
import { replaceDocument, switchTemplate } from '../../core/commands';
import { renderThumbnail } from '../thumbnails/useThumbnails';
import { useEditor, useEditorStore } from '../state/EditorContext';
import { Modal } from '../ui/Modal';

/** 模板封面：用模板新建一份演示，渲染它的第一页 */
function Cover({ template }: { template: TemplateDef }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    const doc = presentationFromTemplate(template);
    renderThumbnail(doc, doc.slides[0]).then((u) => alive && setUrl(u), () => {});
    return () => { alive = false; };
  }, [template]);
  return url ? <img src={url} alt="" /> : <div className="thumb-empty" />;
}

/**
 * 模板库：按场景分类浏览模板。可以用模板新建（替换当前演示，可撤销），
 * 或把模板的风格套用到当前演示（保留内容和自己改过的地方）。
 */
export function TemplateGallery({ onClose }: { onClose: () => void }) {
  const store = useEditorStore();
  const currentId = useEditor((s) => s.doc.templateId);
  const [category, setCategory] = useState<TemplateCategory | 'all'>('all');
  const list = TemplateCatalog.list().filter((t) => category === 'all' || t.category === category);

  const create = (t: TemplateDef) => { store.dispatch(replaceDocument(presentationFromTemplate(t), `用模板新建：${t.name}`)); onClose(); };
  const apply = (t: TemplateDef) => { store.dispatch(switchTemplate(t.id)); onClose(); };

  return (
    <Modal title="模板" onClose={onClose} wide>
      <div className="tabs" role="tablist">
        {[{ id: 'all' as const, label: '全部' }, ...TEMPLATE_CATEGORIES].map((c) => (
          <button key={c.id} role="tab" aria-selected={category === c.id} className={'tab' + (category === c.id ? ' on' : '')}
            onClick={() => setCategory(c.id)}>
            {c.label}
          </button>
        ))}
      </div>
      <div className="template-grid">
        {list.map((t) => (
          <div key={t.id} className={'template-card' + (t.id === currentId ? ' on' : '')}>
            <div className="cover"><Cover template={t} /></div>
            <div className="template-meta">
              <div className="template-name">
                <span className="swatch-dot" style={{ background: t.theme.accent }} />
                <strong>{t.name}</strong>
                {t.id === currentId && <span className="badge">使用中</span>}
              </div>
              <p className="hint">{t.description}</p>
              <p className="hint">
                {t.slides.length} 页 · {TEMPLATE_CATEGORIES.find((c) => c.id === t.category)?.label} · 风格：{resolveLook(t.theme).label}
                {t.music && findBuiltinTrack(t.music.src) ? ` · 配乐：${findBuiltinTrack(t.music.src)!.label}` : ''}
              </p>
              <div className="template-actions">
                <button className="btn small primary" onClick={() => create(t)}>用它新建</button>
                <button className="btn small" disabled={t.id === currentId} onClick={() => apply(t)} title="保留现在的内容，只换画面风格、动效、颜色和音乐">
                  套用到当前演示
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
      <p className="hint">新建会替换当前演示，可以按 Ctrl+Z 撤销。套用只换风格：你改过的布局、动画、镜头、转场都会保留。</p>
    </Modal>
  );
}
