import { useEffect, useMemo, useState } from 'react';
import type { Presentation, Slide } from '../../core/model/types';
import { stagifySlides } from '../../core/commands';
import { EffectCatalog } from '../../core/effects/catalog';
import { LOOKS, resolveLook } from '../../core/looks';
import { canStagify, planStagify, stagifySlide, type StagifyPlan } from '../../core/stagify';
import { renderThumbnail } from '../thumbnails/useThumbnails';
import { useDocument, useEditorStore } from '../state/EditorContext';
import { Icon } from '../ui/Icon';
import { Modal } from '../ui/Modal';

/** 发布会化缺省换成的风格：深色、带光效，发布会的感觉 */
const STAGE_LOOK = 'classic';

interface Row {
  slide: Slide;
  index: number;
  plan: StagifyPlan;
}

/**
 * 发布会化：列出每一页现在的样子和换成智能页面以后的样子，用户逐页勾选，再选一个画面风格，一次应用（可撤销）。
 * 认不出来的页（表格、复杂图表……）保持原样并说明原因。
 */
export function StagifyDialog({ onClose }: { onClose: () => void }) {
  const store = useEditorStore();
  const doc = useDocument();
  const rows = useMemo<Row[]>(
    () => doc.slides.map((slide, index) => ({ slide, index, plan: planStagify(slide, { index, count: doc.slides.length }) })).filter((r) => canStagify(r.slide)),
    [doc],
  );
  const [on, setOn] = useState<ReadonlySet<string>>(() => new Set(rows.filter((r) => 'suggestion' in r.plan).map((r) => r.slide.id)));
  const [look, setLook] = useState(() => (resolveLook(doc.theme).tone === 'dark' ? doc.theme.look ?? STAGE_LOOK : STAGE_LOOK));
  // 预览用的演示：换了风格，页面按建议换好
  const preview = useMemo<Presentation>(() => ({ ...doc, theme: { ...doc.theme, look } }), [doc, look]);
  const chosen = rows.flatMap((r) => ('suggestion' in r.plan && on.has(r.slide.id) ? [[r.slide.id, r.plan.suggestion] as const] : []));

  const toggle = (id: string) => setOn((prev) => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    return next;
  });
  const apply = () => {
    store.dispatch(stagifySlides(new Map(chosen), look));
    onClose();
  };

  return (
    <Modal title="发布会化" onClose={onClose} wide>
      <p className="hint lead">
        把普通页面换成带镜头和动画的智能页面：标题页、要点页、数字页、时间线、图文页……
        左边是现在的样子，右边是换了以后的样子，不合适的页取消勾选就保持原样。换了以后文字还能接着改。
      </p>
      <div className="stagify-look">
        <span className="stagify-label">画面风格</span>
        <div className="chip-grid" role="radiogroup" aria-label="画面风格">
          {LOOKS.map((l) => (
            <button key={l.id} type="button" role="radio" aria-checked={look === l.id} className={'chip look-chip' + (look === l.id ? ' on' : '')}
              title={l.description} onClick={() => setLook(l.id)}>
              <span className="look-dot" style={{ background: `linear-gradient(${l.background.top}, ${l.background.bottom})` }} />
              {l.label}
            </button>
          ))}
        </div>
      </div>
      {rows.length === 0 ? (
        <p className="hint stagify-empty">这份演示里没有可以发布会化的页面（只有导入的页面和用自由元素摆的空白页可以换）。</p>
      ) : (
        <ul className="stagify-list">
          {rows.map((r) => (
            <StagifyRow key={r.slide.id} row={r} doc={doc} preview={preview} checked={on.has(r.slide.id)} onToggle={() => toggle(r.slide.id)} />
          ))}
        </ul>
      )}
      <div className="modal-foot">
        <span className="modal-foot-note">{chosen.length ? `将换 ${chosen.length} 页` : '只换画面风格'}</span>
        <button className="btn ghost" onClick={onClose}>取消</button>
        <button className="btn primary" onClick={apply}><Icon name="wand" />应用（可撤销）</button>
      </div>
    </Modal>
  );
}

function StagifyRow({ row, doc, preview, checked, onToggle }: {
  row: Row; doc: Presentation; preview: Presentation; checked: boolean; onToggle: () => void;
}) {
  const { slide, plan, index } = row;
  const suggestion = 'suggestion' in plan ? plan.suggestion : null;
  const after = useMemo(() => (suggestion ? stagifySlide(slide, suggestion) : null), [slide, suggestion]);
  const name = suggestion ? EffectCatalog.get(suggestion.effect)?.name : undefined;
  return (
    <li className={'stagify-row' + (suggestion && checked ? ' on' : '') + (suggestion ? '' : ' keep')}>
      <label className="stagify-check">
        <input type="checkbox" checked={!!suggestion && checked} disabled={!suggestion} onChange={onToggle} />
        <span className="stagify-num">{index + 1}</span>
      </label>
      <Thumb doc={doc} slide={slide} />
      <Icon name="chevronRight" size={18} className="stagify-arrow" />
      {after ? <Thumb doc={preview} slide={after} dim={!checked} /> : <div className="stagify-thumb stagify-keep">保持原样</div>}
      <div className="stagify-why">
        <strong>{name ?? '不换'}</strong>
        <span className="hint">{'suggestion' in plan ? plan.suggestion.reason : plan.keep}</span>
      </div>
    </li>
  );
}

/** 一页的缩略图（异步画好之前是空白占位） */
function Thumb({ doc, slide, dim }: { doc: Presentation; slide: Slide; dim?: boolean }) {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    let live = true;
    renderThumbnail(doc, slide).then((u) => live && setUrl(u)).catch(() => {});
    return () => { live = false; };
  }, [doc, slide]);
  return (
    <div className={'stagify-thumb' + (dim ? ' dim' : '')}>
      {url ? <img src={url} alt="" /> : null}
    </div>
  );
}
