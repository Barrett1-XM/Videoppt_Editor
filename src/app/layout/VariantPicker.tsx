import type { EffectMeta, SketchBox } from '../../core/effects/types';
import { resolveVariant } from '../../core/effects/types';

/** 版式示意图：画面按 16:9 缩小，每一块按类型上色（标题深、正文浅、图片和色块用主题色） */
export function Sketch({ boxes }: { boxes: readonly SketchBox[] }) {
  return (
    <svg viewBox="0 0 160 90" aria-hidden="true">
      <rect className="vs-frame" x="0.5" y="0.5" width="159" height="89" rx="5" />
      {boxes.map((b, i) => (
        <rect key={i} className={'vs-' + b.kind} x={b.x * 160} y={b.y * 90} width={b.w * 160} height={b.h * 90}
          rx={b.kind === 'card' || b.kind === 'image' ? 3 : b.kind === 'accent' ? 1 : 1.5} />
      ))}
    </svg>
  );
}

/** 属性面板里的版式选择：每个版式一张示意图，点一下就换 */
export function VariantPicker({ meta, value, onPick }: { meta: EffectMeta; value: string | undefined; onPick: (id: string) => void }) {
  const current = resolveVariant(meta, value);
  if (meta.variants.length < 2) return null;
  return (
    <div className="variant-grid" role="radiogroup" aria-label="版式">
      {meta.variants.map((v) => (
        <button key={v.id} type="button" role="radio" aria-checked={v.id === current}
          className={'variant-tile' + (v.id === current ? ' on' : '')} onClick={() => onPick(v.id)}>
          <Sketch boxes={v.sketch} />
          <span>{v.label}</span>
        </button>
      ))}
    </div>
  );
}
