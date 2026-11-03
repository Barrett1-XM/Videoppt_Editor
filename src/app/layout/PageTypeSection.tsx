import { useState } from 'react';
import type { Slide } from '../../core/model/types';
import { EffectCatalog } from '../../core/effects/catalog';
import { resolveVariant } from '../../core/effects/types';
import { changeSlideEffect } from '../../core/commands';
import { canStagify } from '../../core/stagify';
import { useEditorStore } from '../state/EditorContext';
import { dialogs } from '../state/dialogs';
import { detachSmartPage } from '../actions/detach';
import { Sketch } from './VariantPicker';
import { Icon } from '../ui/Icon';
import { PanelSection } from '../ui/PanelSection';

/**
 * 页面类型：平时只显示现在是哪种页面（示意图 + 名字 + 一句话说明），点"更换"才展开全部类型。
 * 换类型时内容尽量保留（同名字段沿用），所以放心试。
 * 智能页面可以"拆成自由元素"（每样东西都能单独拖、单独改）；摆着自由元素的空白页可以"发布会化"。
 */
export function PageTypeSection({ slide }: { slide: Slide }) {
  const store = useEditorStore();
  const [open, setOpen] = useState(false);
  const meta = EffectCatalog.require(slide.effect);
  const variantId = resolveVariant(meta, slide.variant);
  const variant = meta.variants.find((v) => v.id === variantId) ?? meta.variants[0];

  return (
    <PanelSection title="页面类型">
      <div className="type-card">
        <Sketch boxes={variant.sketch} />
        <strong>{meta.name}</strong>
        <button type="button" className={'btn small' + (open ? ' pressed' : '')} aria-expanded={open} onClick={() => setOpen(!open)}>
          更换<Icon name="chevronDown" size={12} className={open ? 'flip' : undefined} />
        </button>
        <p className="hint">{meta.description}</p>
      </div>
      {slide.effect !== 'blank' && <DetachAction slide={slide} />}
      {canStagify(slide) && (
        <button type="button" className="btn small block type-action" onClick={() => dialogs.open('stagify')}>
          <Icon name="wand" />发布会化…
        </button>
      )}
      {open && (
        <div className="effect-grid type-picker">
          {EffectCatalog.list().map((e) => (
            <button key={e.type} className={'effect-chip' + (e.type === slide.effect ? ' on' : '')} title={e.description}
              onClick={() => store.dispatch(changeSlideEffect(slide.id, e.type))}>
              {e.name}
            </button>
          ))}
        </div>
      )}
    </PanelSection>
  );
}

/** 拆成自由元素：先说明会发生什么，确认后再拆（可撤销） */
function DetachAction({ slide }: { slide: Slide }) {
  const store = useEditorStore();
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    try {
      await detachSmartPage(store, slide.id);
    } finally {
      setBusy(false);
      setConfirm(false);
    }
  };
  if (!confirm) {
    return (
      <button type="button" className="btn small block type-action" onClick={() => setConfirm(true)}>
        <Icon name="ungroup" />拆成自由元素
      </button>
    );
  }
  return (
    <div className="type-confirm">
      <p className="hint">文字、图片、图表会变成能单独拖动、改样式的元素，位置不变；光效、装饰线、3D 模型这类会去掉。可以按 Ctrl+Z 撤销。</p>
      <div className="type-confirm-actions">
        <button type="button" className="btn small ghost" disabled={busy} onClick={() => setConfirm(false)}>取消</button>
        <button type="button" className="btn small primary" disabled={busy} onClick={run}>{busy ? '正在拆…' : '拆开'}</button>
      </div>
    </div>
  );
}
