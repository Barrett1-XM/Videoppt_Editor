import { useState } from 'react';
import type { Slide } from '../../core/model/types';
import { EffectCatalog } from '../../core/effects/catalog';
import { resolveVariant } from '../../core/effects/types';
import { changeSlideEffect } from '../../core/commands';
import { useEditorStore } from '../state/EditorContext';
import { Sketch } from './VariantPicker';
import { Icon } from '../ui/Icon';
import { PanelSection } from '../ui/PanelSection';

/**
 * 页面类型：平时只显示现在是哪种页面（示意图 + 名字 + 一句话说明），点"更换"才展开全部类型。
 * 换类型时内容尽量保留（同名字段沿用），所以放心试。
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
