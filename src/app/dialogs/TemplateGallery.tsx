import { useEffect, useRef, useState } from 'react';
import {
  TEMPLATE_CATEGORIES, TemplateCatalog, deckFromUserTemplate, normalizeTemplateName, presentationFromTemplate,
  type TemplateCategory, type TemplateDef,
} from '../../core/templates';
import { findBuiltinTrack } from '../../core/music/catalog';
import { resolveLook } from '../../core/looks';
import { replaceDocument, switchTemplate } from '../../core/commands';
import { Library, type UserTemplateRecord } from '../../services/storage/library';
import { renderThumbnail } from '../thumbnails/useThumbnails';
import { useEditor, useEditorStore } from '../state/EditorContext';
import { dialogs } from '../state/dialogs';
import { Modal } from '../ui/Modal';
import { Icon } from '../ui/Icon';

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

type Tab = TemplateCategory | 'all' | 'mine';

/**
 * 模板库：按场景分类浏览模板。可以用模板新建（替换当前演示，可撤销），
 * 或把模板的风格套用到当前演示（保留内容和自己改过的地方）。
 * "我的模板"是自己存的模板（文件 → 存为模板），可以用它新建、改名、删除。
 */
export function TemplateGallery({ onClose }: { onClose: () => void }) {
  const store = useEditorStore();
  const currentId = useEditor((s) => s.doc.templateId);
  const [tab, setTab] = useState<Tab>('all');
  const mine = useUserTemplates();
  // 有自己的模板时，打开就先看"我的模板"（只在第一次读到列表时切换，之后跟着用户点）
  const settled = useRef(false);
  useEffect(() => {
    if (settled.current || !mine) return;
    settled.current = true;
    if (mine.length) setTab('mine');
  }, [mine]);
  const list = TemplateCatalog.list().filter((t) => tab === 'all' || t.category === tab);

  const create = (t: TemplateDef) => { store.dispatch(replaceDocument(presentationFromTemplate(t), `用模板新建：${t.name}`)); onClose(); };
  const apply = (t: TemplateDef) => { store.dispatch(switchTemplate(t.id)); onClose(); };
  const tabs: { id: Tab; label: string }[] = [{ id: 'mine', label: `我的模板${mine?.length ? `（${mine.length}）` : ''}` }, { id: 'all', label: '全部' }, ...TEMPLATE_CATEGORIES];

  return (
    <Modal title="模板" onClose={onClose} wide>
      <div className="tabs" role="tablist">
        {tabs.map((c) => (
          <button key={c.id} role="tab" aria-selected={tab === c.id} className={'tab' + (tab === c.id ? ' on' : '')} onClick={() => setTab(c.id)}>
            {c.label}
          </button>
        ))}
      </div>
      {tab === 'mine' ? (
        <MyTemplates list={mine} onClose={onClose} />
      ) : (
        <>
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
        </>
      )}
    </Modal>
  );
}

/** 本机存着的"我的模板"，存、删、改名后自动刷新；null = 还在读 */
function useUserTemplates(): UserTemplateRecord[] | null {
  const [list, setList] = useState<UserTemplateRecord[] | null>(null);
  useEffect(() => {
    const load = () => { Library.listTemplates().then(setList, () => setList([])); };
    load();
    return Library.subscribe(load);
  }, []);
  return list;
}

const formatDate = (ms: number) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

function MyTemplates({ list, onClose }: { list: UserTemplateRecord[] | null; onClose: () => void }) {
  const store = useEditorStore();
  const [renaming, setRenaming] = useState<string | null>(null);
  const [error, setError] = useState('');

  const create = (r: UserTemplateRecord) => {
    try {
      store.dispatch(replaceDocument(deckFromUserTemplate(Library.templateDocument(r)), `用模板新建：${r.name}`));
      onClose();
    } catch (e) {
      setError(`模板"${r.name}"打不开：${(e as Error).message || e}`);
    }
  };
  const saveCurrent = () => { onClose(); dialogs.open('save-template'); };

  return (
    <>
      <div className="mine-head">
        <p className="hint">把做好的演示存成模板：页面、画面风格、品牌、母版、页码页脚、音乐都在，下次直接改内容。</p>
        <button type="button" className="btn small primary" onClick={saveCurrent}><Icon name="bookmarkPlus" size={14} />把当前演示存为模板…</button>
      </div>
      {error && <p className="form-error">{error}</p>}
      {list === null ? (
        <p className="hint">正在读取…</p>
      ) : !list.length ? (
        <p className="empty-note">还没有自己的模板。做好一份演示后，点上面的"把当前演示存为模板"（也在"文件"菜单里）。</p>
      ) : (
        <div className="template-grid">
          {list.map((r) => (
            <div key={r.id} className="template-card">
              <div className="cover">{r.cover ? <img src={r.cover} alt="" /> : <div className="thumb-empty" />}</div>
              <div className="template-meta">
                <div className="template-name">
                  {renaming === r.id ? (
                    <input className="template-rename" type="text" defaultValue={r.name} autoFocus aria-label="模板名"
                      onBlur={(e) => { void Library.renameTemplate(r.id, normalizeTemplateName(e.target.value, r.name)); setRenaming(null); }}
                      onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') setRenaming(null); }} />
                  ) : (
                    <strong title="双击改名" onDoubleClick={() => setRenaming(r.id)}>{r.name}</strong>
                  )}
                </div>
                <p className="hint">{r.slides} 页 · 存于 {formatDate(r.savedAt)}</p>
                <div className="template-actions">
                  <button className="btn small primary" onClick={() => create(r)}>用它新建</button>
                  <button className="btn small" onClick={() => setRenaming(r.id)}>改名</button>
                  <button className="btn small ghost danger" onClick={() => void Library.removeTemplate(r.id)} title="从我的模板里删掉（不影响用它做过的演示）">删除</button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
