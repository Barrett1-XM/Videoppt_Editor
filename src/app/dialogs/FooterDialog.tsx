import { useState } from 'react';
import type { DeckFooter } from '../../core/model/types';
import { setFooter } from '../../core/commands';
import { FOOTER_TEXT_MAX, LOGO_CORNERS } from '../../core/footer';
import { readImageFile } from '../../services/platform/readImageFile';
import { useEditor, useEditorStore } from '../state/EditorContext';
import { Modal } from '../ui/Modal';
import { Icon } from '../ui/Icon';

/** Logo 读进来的最长边（画面上最大约 1.8 × 0.42，512 像素在 4K 成片里也清楚） */
const LOGO_SIDE = 512;

/**
 * 页码和页脚：页码（可带总页数）、页脚文字、Logo，整份演示统一设置，改了立刻在画布上看到。
 * 上面的小样张显示它们各在画面的哪个角。某一页不想要时，在那一页的属性面板里关掉。
 */
export function FooterDialog({ onClose }: { onClose: () => void }) {
  const store = useEditorStore();
  const footer = useEditor((s) => s.doc.footer) ?? {};
  const count = useEditor((s) => s.doc.slides.length);
  const [error, setError] = useState('');
  // 输入框里的字单独存一份：存进文档的会去掉首尾空格，直接回显的话打不出词中间的空格
  const [text, setText] = useState(footer.text ?? '');

  const patch = (p: Partial<DeckFooter>, seal = true) => {
    store.dispatch(setFooter({ ...footer, ...p }));
    if (seal) store.sealHistory();
  };

  const pickLogo = async (file: File | undefined) => {
    if (!file) return;
    setError('');
    try {
      patch({ logo: await readImageFile(file, LOGO_SIDE) });
    } catch (e) {
      setError(`图片读取失败：${(e as Error).message || e}`);
    }
  };

  const logoAt = footer.logoAt ?? 'top-right';
  const number = footer.number ? (footer.total ? `2 / ${count}` : '2') : '';
  const any = !!(footer.number || footer.text || footer.logo);

  return (
    <Modal title="页码和页脚" onClose={onClose}>
      <div className="footer-sample" aria-hidden="true">
        {footer.logo && <img className={`footer-sample-logo ${logoAt}`} src={footer.logo} alt="" />}
        {footer.text && <span className="footer-sample-text">{footer.text}</span>}
        {number && <span className="footer-sample-number">{number}</span>}
        {!footer.logo && !footer.text && !number && <span className="footer-sample-empty">还没有设置页码、页脚或 Logo</span>}
      </div>

      <div className="footer-form">
        <label className="check">
          <input type="checkbox" checked={!!footer.number} onChange={(e) => patch({ number: e.target.checked || undefined })} />
          页码（右下角）
        </label>
        <label className={'check indent' + (footer.number ? '' : ' disabled')}>
          <input type="checkbox" disabled={!footer.number} checked={!!footer.total} onChange={(e) => patch({ total: e.target.checked || undefined })} />
          带总页数，例如 2 / {count}
        </label>

        <label className="field" htmlFor="footer-text">
          <span>页脚文字（左下角）</span>
          <input id="footer-text" type="text" maxLength={FOOTER_TEXT_MAX} value={text} placeholder="例如：星火科技 · 2026 创新创业大赛"
            onChange={(e) => { setText(e.target.value); patch({ text: e.target.value }, false); }} onBlur={store.sealHistory} />
        </label>

        <div className="field">
          <span>Logo</span>
          <div className="row">
            <label className="btn small file-btn">
              <Icon name="upload" size={14} />{footer.logo ? '换一张' : '上传 Logo'}
              <input type="file" accept="image/*" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; void pickLogo(f); }} />
            </label>
            {footer.logo && <button type="button" className="btn small ghost" onClick={() => patch({ logo: undefined })}>去掉</button>}
          </div>
          {footer.logo && (
            <div className="chip-grid two" role="radiogroup" aria-label="Logo 位置">
              {LOGO_CORNERS.map((c) => (
                <button key={c.id} type="button" role="radio" aria-checked={logoAt === c.id} className={'chip' + (logoAt === c.id ? ' on' : '')}
                  onClick={() => patch({ logoAt: c.id === 'top-right' ? undefined : c.id })}>
                  {c.label}
                </button>
              ))}
            </div>
          )}
          {error && <p className="warn small">{error}</p>}
        </div>

        <label className={'check' + (any ? '' : ' disabled')}>
          <input type="checkbox" disabled={!any} checked={!!footer.onCover} onChange={(e) => patch({ onCover: e.target.checked || undefined })} />
          封面（第一页）也显示
        </label>
      </div>
      <p className="hint">用透明背景的 PNG Logo 效果最好。它们贴在画面的角上，不跟着镜头动；某一页不想要（比如全屏图片页），在那一页右侧的"页码和页脚"里关掉。</p>
    </Modal>
  );
}
