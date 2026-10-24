import { EffectCatalog } from '../../core/effects/catalog';
import type { EffectCategory } from '../../core/effects/types';
import { Sketch } from '../layout/VariantPicker';
import { Modal } from '../ui/Modal';

const GROUPS: { id: EffectCategory; label: string }[] = [
  { id: 'free', label: '自由排版' },
  { id: 'opening', label: '开场和分隔' },
  { id: 'content', label: '内容' },
  { id: 'data', label: '数据' },
  { id: 'closing', label: '结尾' },
];

/** 添加一页：按用途分组，每种页面配一张默认版式的示意图（空白页放在最前，自己插入文字、形状、图片） */
export function AddSlideDialog({ onPick, onClose }: { onPick: (effect: string) => void; onClose: () => void }) {
  const all = EffectCatalog.list();
  return (
    <Modal title="添加一页" onClose={onClose}>
      {GROUPS.map((g) => {
        const list = all.filter((e) => e.category === g.id);
        if (!list.length) return null;
        return (
          <section key={g.id} className="add-group">
            <h3 className="add-group-title">{g.label}</h3>
            <div className="add-grid">
              {list.map((e) => (
                <button key={e.type} className="add-option" onClick={() => onPick(e.type)}>
                  <Sketch boxes={e.variants[0].sketch} />
                  <strong>{e.name}</strong>
                  <span className="hint">{e.description}</span>
                  {e.variants.length > 1 && <span className="add-variants">{e.variants.length} 种版式</span>}
                </button>
              ))}
            </div>
          </section>
        );
      })}
    </Modal>
  );
}
