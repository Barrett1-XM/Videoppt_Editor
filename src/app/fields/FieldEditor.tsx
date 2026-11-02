import type { ValueFieldDef } from '../../core/effects/types';
import type { PropValue } from '../../core/model/types';
import { readImageFile } from '../../services/platform/readImageFile';
import { ModelField } from './ModelField';
import { AiRewrite } from '../ai/AiRewrite';

/**
 * 按字段类型渲染对应的输入控件。新增字段类型（如下拉框、字体选择）时只改这里。
 * onCommit 在失去焦点时调用，用来结束一次连续输入的撤销合并。
 * 列表字段由 ListFieldEditor 负责，它对每一条的每个字段再调用这里；idPrefix 让同名字段的 id 不重复。
 * 文字字段旁边有"AI 改写"按钮；where 是给 AI 的位置说明（列表里是"要点 2 · 描述"）。
 */
export function FieldEditor({ field, value, onChange, onCommit, idPrefix, where }: {
  field: ValueFieldDef;
  value: PropValue | undefined;
  onChange: (v: PropValue) => void;
  onCommit: () => void;
  idPrefix?: string;
  where?: string;
}) {
  const v = value ?? '';
  const id = `field-${idPrefix ? idPrefix + '-' : ''}${field.key}`;
  const writable = field.kind === 'text' || field.kind === 'textarea';
  return (
    <label className="field" htmlFor={id}>
      <span className="field-head">
        {field.label}
        {writable && <AiRewrite value={String(v)} where={where ?? field.label} onApply={(t) => { onChange(t); onCommit(); }} />}
      </span>
      {field.kind === 'text' && <input id={id} value={String(v)} onChange={(e) => onChange(e.target.value)} onBlur={onCommit} />}
      {field.kind === 'textarea' && <textarea id={id} rows={2} value={String(v)} onChange={(e) => onChange(e.target.value)} onBlur={onCommit} />}
      {field.kind === 'number' && (
        <input id={id} type="number" value={Number(v)} min={field.min} max={field.max} step={field.step ?? 'any'}
          onChange={(e) => onChange(Number(e.target.value))} onBlur={onCommit} />
      )}
      {field.kind === 'select' && (
        <div className="chip-grid three" role="radiogroup" id={id}>
          {field.options.map((o) => (
            <button key={o.value} type="button" role="radio" aria-checked={v === o.value} className={'chip' + (v === o.value ? ' on' : '')}
              onClick={() => { onChange(o.value); onCommit(); }}>
              {o.label}
            </button>
          ))}
        </div>
      )}
      {field.kind === 'color' && <input id={id} type="color" value={String(v)} onChange={(e) => onChange(e.target.value)} onBlur={onCommit} />}
      {field.kind === 'model' && <ModelField id={id} value={String(v)} onChange={(m) => { onChange(m); onCommit(); }} />}
      {field.kind === 'image' && (
        <div className="image-field">
          {v ? <img src={String(v)} alt="" /> : <div className="img-empty">未上传</div>}
          <div className="row">
            <span className="btn small file">
              选择图片
              <input id={id} type="file" accept="image/*" onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (file) { onChange(await readImageFile(file)); onCommit(); }
              }} />
            </span>
            {v ? <button className="btn small ghost" onClick={() => { onChange(''); onCommit(); }}>移除</button> : null}
          </div>
        </div>
      )}
    </label>
  );
}
