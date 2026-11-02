import type { DiagramItem, DiagramObject, Slide } from '../../../core/model/types';
import { updateObject, type ObjectPatch } from '../../../core/commands';
import {
  DIAGRAM_DETAIL_CHARS, DIAGRAM_ITEMS_MAX, DIAGRAM_LAYOUTS, DIAGRAM_LEVEL_MAX, DIAGRAM_TEXT_CHARS, DIAGRAM_TEXT_MAX, DIAGRAM_TEXT_MIN, DIAGRAM_TEXT_SIZE,
  defaultColors, findDiagramLayout, switchDiagramLayout,
} from '../../../core/objects';
import { pxToUnits, unitsToPx } from '../../../core/layout';
import { useEditorStore } from '../../state/EditorContext';
import { DiagramPreview } from '../../insert/previews';
import { NumberInput } from '../../ui/NumberInput';
import { PanelSection } from '../../ui/PanelSection';
import { Icon } from '../../ui/Icon';

/**
 * 智能图示：换版式（条目不变）、编辑条目（标题、说明，层级版式可以缩进）、配色、字号。
 * 画面随输入实时变化；连续输入合并成一步撤销。
 */
export function DiagramSection({ slide, diagram }: { slide: Slide; diagram: DiagramObject }) {
  const store = useEditorStore();
  const layout = findDiagramLayout(diagram.layout)!;
  const tree = diagram.layout === 'hierarchy';
  const apply = (patch: ObjectPatch, label: string, mergeKey?: string) => store.dispatch(updateObject(slide.id, diagram.id, patch, label, mergeKey));
  const setItems = (items: DiagramItem[], label: string, mergeKey?: string) => apply({ items }, label, mergeKey);
  const edit = (i: number, patch: Partial<DiagramItem>, field: string) =>
    setItems(diagram.items.map((it, j) => (j === i ? { ...it, ...patch } : it)), '编辑图示文字', `diagram-${field}-${i}`);
  const move = (from: number, to: number) => {
    const list = [...diagram.items];
    const [it] = list.splice(from, 1);
    list.splice(to, 0, it);
    setItems(list, '调整图示顺序');
  };
  const indent = (i: number, d: 1 | -1) => edit(i, { level: Math.max(0, Math.min(DIAGRAM_LEVEL_MAX, (diagram.items[i].level ?? 0) + d)) }, `level-${d}`);
  const add = () => {
    const last = diagram.items[diagram.items.length - 1];
    const next: DiagramItem = { text: `第 ${diagram.items.length + 1} 项` };
    if (tree && last?.level) next.level = last.level;
    setItems([...diagram.items, next], '添加图示条目');
  };
  const colors = diagram.colors ?? defaultColors(diagram.layout);
  const hidden = diagram.items.length - layout.max;

  return (
    <PanelSection title="图示">
      <div className="diagram-layouts" role="radiogroup" aria-label="图示版式">
        {DIAGRAM_LAYOUTS.map((l) => {
          const on = l.id === diagram.layout;
          return (
            <button key={l.id} type="button" role="radio" aria-checked={on} className={'diagram-layout' + (on ? ' on' : '')} title={l.description}
              onClick={() => !on && apply(switchDiagramLayout(diagram, l.id), '换图示版式')}>
              <DiagramPreview layout={l.id} width={40} />
              <span>{l.label}</span>
            </button>
          );
        })}
      </div>
      <p className="hint">{layout.description}{tree && '。用缩进按钮把一项放到上一项的下面。'}</p>

      <div className="diagram-items">
        {diagram.items.map((it, i) => {
          const level = it.level ?? 0;
          const off = i >= layout.max;
          return (
            <div key={i} className={'diagram-item' + (off ? ' off' : '')} style={tree ? { paddingLeft: level * 14 } : undefined}>
              <div className="diagram-item-row">
                <input type="text" aria-label={`第 ${i + 1} 项`} maxLength={DIAGRAM_TEXT_CHARS} value={it.text} placeholder={`第 ${i + 1} 项`}
                  onChange={(e) => edit(i, { text: e.target.value }, 'text')} onBlur={store.sealHistory} />
                {tree && (
                  <>
                    <button type="button" className="icon-btn sm" disabled={level === 0} title="提升一级" aria-label={`第 ${i + 1} 项提升一级`}
                      onClick={() => indent(i, -1)}><Icon name="indentLess" size={14} /></button>
                    <button type="button" className="icon-btn sm" disabled={i === 0 || level >= DIAGRAM_LEVEL_MAX} title="降一级（放到上一项下面）"
                      aria-label={`第 ${i + 1} 项降一级`} onClick={() => indent(i, 1)}><Icon name="indentMore" size={14} /></button>
                  </>
                )}
                <button type="button" className="icon-btn sm" disabled={i === 0} title="上移" aria-label={`第 ${i + 1} 项上移`}
                  onClick={() => move(i, i - 1)}><Icon name="arrowUp" size={14} /></button>
                <button type="button" className="icon-btn sm" disabled={i === diagram.items.length - 1} title="下移" aria-label={`第 ${i + 1} 项下移`}
                  onClick={() => move(i, i + 1)}><Icon name="arrowDown" size={14} /></button>
                <button type="button" className="icon-btn sm" disabled={diagram.items.length <= 1} title="删除" aria-label={`删除第 ${i + 1} 项`}
                  onClick={() => setItems(diagram.items.filter((_, j) => j !== i), '删除图示条目')}><Icon name="trash" size={14} /></button>
              </div>
              <input type="text" className="diagram-detail" aria-label={`第 ${i + 1} 项的说明`} maxLength={DIAGRAM_DETAIL_CHARS} value={it.detail ?? ''}
                placeholder="说明（可不填）" onChange={(e) => edit(i, { detail: e.target.value || undefined }, 'detail')} onBlur={store.sealHistory} />
            </div>
          );
        })}
      </div>
      <button type="button" className="btn small ghost list-add" disabled={diagram.items.length >= DIAGRAM_ITEMS_MAX} onClick={add}>
        <Icon name="plus" size={14} />{diagram.items.length >= DIAGRAM_ITEMS_MAX ? `最多 ${DIAGRAM_ITEMS_MAX} 项` : '添加一项'}
      </button>
      {hidden > 0 && <p className="hint note">"{layout.label}"最多画 {layout.max} 项，后面 {hidden} 项先不显示（换个版式就会出来）。</p>}

      <div className="chip-grid two diagram-colors" role="radiogroup" aria-label="图示配色">
        {([['accent', '主题色深浅'], ['multi', '多彩']] as const).map(([id, label]) => (
          <button key={id} type="button" role="radio" aria-checked={colors === id} className={'chip' + (colors === id ? ' on' : '')}
            onClick={() => apply({ colors: id === defaultColors(diagram.layout) ? undefined : id }, '图示配色')}>
            {label}
          </button>
        ))}
      </div>
      <label className="field inline" htmlFor="diagram-text">
        <span className="label" title="标题的字号（像素，按 1080p 成片计），放不下时会自动缩小">字号</span>
        <NumberInput id="diagram-text" step={1} digits={0} value={unitsToPx(diagram.textSize ?? DIAGRAM_TEXT_SIZE)}
          onChange={(px) => apply({ textSize: Math.min(DIAGRAM_TEXT_MAX, Math.max(DIAGRAM_TEXT_MIN, pxToUnits(px))) }, '图示文字大小', 'diagram-text')}
          onCommit={store.sealHistory} />
      </label>
    </PanelSection>
  );
}
