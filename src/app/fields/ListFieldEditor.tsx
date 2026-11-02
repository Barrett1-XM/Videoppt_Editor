import type { ListFieldDef } from '../../core/effects/types';
import type { PropItem } from '../../core/model/types';
import { FieldEditor } from './FieldEditor';
import { Icon } from '../ui/Icon';

/**
 * 列表字段（要点、成员、时间节点……）：每条一个小卡片，可以上移、下移、删除，底部"添加"。
 * 条数到了上限 / 下限时对应按钮不可用。
 */
export function ListFieldEditor({ field, items, onAdd, onRemove, onMove, onChange, onCommit }: {
  field: ListFieldDef;
  items: PropItem[];
  onAdd: () => void;
  onRemove: (index: number) => void;
  onMove: (from: number, to: number) => void;
  onChange: (index: number, key: string, value: string | number) => void;
  onCommit: () => void;
}) {
  const canRemove = items.length > field.min;
  return (
    <div className="list-field">
      <div className="list-field-head">
        <span>{field.label}</span>
        <span className="list-count">{items.length} / {field.max}</span>
      </div>
      {items.map((item, i) => (
        <div className="list-item" key={i}>
          <div className="list-item-head">
            <strong>{field.itemLabel} {i + 1}</strong>
            <span className="spacer" />
            <button type="button" className="icon-btn sm" disabled={i === 0} onClick={() => onMove(i, i - 1)}
              title="上移" aria-label={`上移${field.itemLabel} ${i + 1}`}><Icon name="arrowUp" size={14} /></button>
            <button type="button" className="icon-btn sm" disabled={i === items.length - 1} onClick={() => onMove(i, i + 1)}
              title="下移" aria-label={`下移${field.itemLabel} ${i + 1}`}><Icon name="arrowDown" size={14} /></button>
            <button type="button" className="icon-btn sm" disabled={!canRemove} onClick={() => onRemove(i)}
              title={canRemove ? '删除' : `至少保留 ${field.min} 条`} aria-label={`删除${field.itemLabel} ${i + 1}`}><Icon name="trash" size={14} /></button>
          </div>
          {field.fields.map((f) => (
            <FieldEditor key={f.key} idPrefix={`${field.key}-${i}`} field={f} value={item[f.key]} where={`${field.itemLabel} ${i + 1} · ${f.label}`}
              onChange={(v) => onChange(i, f.key, typeof v === 'number' ? v : String(v))} onCommit={onCommit} />
          ))}
        </div>
      ))}
      <button type="button" className="btn small ghost list-add" disabled={items.length >= field.max} onClick={onAdd}>
        <Icon name="plus" size={14} />
        {items.length >= field.max ? `最多 ${field.max} 条` : `添加${field.itemLabel}`}
      </button>
    </div>
  );
}
