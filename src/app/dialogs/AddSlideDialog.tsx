import { EffectCatalog } from '../../core/effects/catalog';
import { Modal } from '../ui/Modal';

export function AddSlideDialog({ onPick, onClose }: { onPick: (effect: string) => void; onClose: () => void }) {
  return (
    <Modal title="添加一页" onClose={onClose}>
      <div className="add-grid">
        {EffectCatalog.list().map((e) => (
          <button key={e.type} className="add-option" onClick={() => onPick(e.type)}>
            <strong>{e.name}</strong>
            <span className="muted small">{e.description}</span>
          </button>
        ))}
      </div>
    </Modal>
  );
}
