import { useEffect, useState } from 'react';
import { USER_TEMPLATE_NAME_MAX, normalizeTemplateName, templateOfDeck } from '../../core/templates';
import { Library } from '../../services/storage/library';
import { renderThumbnail } from '../thumbnails/useThumbnails';
import { deckChrome } from '../../core/footer';
import { useDocument } from '../state/EditorContext';
import { dialogs } from '../state/dialogs';
import { Modal } from '../ui/Modal';
import { Icon } from '../ui/Icon';

/**
 * 存为模板：把当前演示（页面、风格、品牌、母版、页脚、音乐）存进"我的模板"，以后新建时从它开始。
 * 存在这台电脑的浏览器里；演讲备注缺省不带。
 */
export function SaveTemplateDialog({ onClose }: { onClose: () => void }) {
  const doc = useDocument();
  const [name, setName] = useState(doc.title);
  const [keepNotes, setKeepNotes] = useState(false);
  const [cover, setCover] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const notes = doc.slides.filter((s) => s.notes?.trim()).length;

  useEffect(() => {
    let alive = true;
    renderThumbnail(doc, doc.slides[0], deckChrome(doc)(doc.slides[0].id)).then((u) => alive && setCover(u), () => {});
    return () => { alive = false; };
  }, [doc]);

  const save = async () => {
    setBusy(true);
    setError('');
    try {
      await Library.saveTemplate(normalizeTemplateName(name), templateOfDeck(doc, { keepNotes }), cover ?? undefined);
      onClose();
      dialogs.open('templates');
    } catch (e) {
      setError(`保存失败：${(e as Error).message || e}。浏览器的本地存储可能已满或被禁用。`);
      setBusy(false);
    }
  };

  return (
    <Modal title="存为模板" onClose={onClose}>
      <div className="save-template">
        <div className="save-template-cover thumb">{cover ? <img src={cover} alt="" /> : <div className="thumb-empty" />}</div>
        <div className="save-template-form">
          <label className="field" htmlFor="template-name">
            <span>模板名</span>
            <input id="template-name" type="text" maxLength={USER_TEMPLATE_NAME_MAX} value={name} autoFocus
              onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !busy) void save(); }} />
          </label>
          <p className="hint">{doc.slides.length} 页，连同画面风格、品牌、母版、页码页脚和音乐一起存。</p>
          <label className={'check' + (notes ? '' : ' disabled')}>
            <input type="checkbox" disabled={!notes} checked={keepNotes && notes > 0} onChange={(e) => setKeepNotes(e.target.checked)} />
            带上演讲备注{notes ? `（${notes} 页有备注）` : ''}
          </label>
        </div>
      </div>
      {error && <p className="form-error">{error}</p>}
      <p className="hint">模板存在这台电脑的浏览器里，在"模板 → 我的模板"里找到。换电脑用时，先"文件 → 保存为工程文件"带过去。</p>
      <div className="modal-foot">
        <button type="button" className="btn ghost" onClick={onClose}>取消</button>
        <button type="button" className="btn primary" disabled={busy} onClick={() => void save()}><Icon name="bookmarkPlus" size={14} />存为模板</button>
      </div>
    </Modal>
  );
}
