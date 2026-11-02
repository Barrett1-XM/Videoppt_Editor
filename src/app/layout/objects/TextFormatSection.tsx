import type { ListKind, Slide, TextStyle } from '../../../core/model/types';
import { FONTS } from '../../../core/fonts';
import {
  FONT_ROLES, LINE_HEIGHT_MAX, LINE_HEIGHT_MIN, PARA_SPACING_MAX, SPACING_MAX, SPACING_MIN, TEXT_SIZE_MAX, TEXT_SIZE_MIN, runIsBold, runStyle,
  type TextAlign, type TextVAlign,
} from '../../../core/objects';
import type { FlagKey } from '../../../core/richtext';
import { pxToUnits, unitsToPx } from '../../../core/layout';
import { useEditorStore } from '../../state/EditorContext';
import { useSlideLook } from '../../state/useSlideLook';
import { useRichEditing } from '../../state/richEditing';
import { useTableSelection } from '../../state/tableSelection';
import {
  alignOf, applyTextStyle, cellPart, displayStyleOf, hasFlag, indentText, listKindOf, setListKind, setTextAlign, setTextFormat, stepFontSize, textStyleOf,
  toggleTextFlag, type TextHolder,
} from '../../actions/textFormat';
import { ColorPicker } from '../../ui/ColorPicker';
import { NumberInput } from '../../ui/NumberInput';
import { SliderField } from '../../ui/SliderField';
import { PanelSection } from '../../ui/PanelSection';
import { Icon, type IconName } from '../../ui/Icon';

const FLAGS: readonly { id: FlagKey; icon: IconName; label: string }[] = [
  { id: 'bold', icon: 'bold', label: '加粗（Ctrl+B）' },
  { id: 'italic', icon: 'italic', label: '斜体（Ctrl+I）' },
  { id: 'underline', icon: 'underline', label: '下划线（Ctrl+U）' },
  { id: 'strike', icon: 'strike', label: '删除线' },
];

const ALIGNS: readonly { id: TextAlign; icon: IconName; label: string }[] = [
  { id: 'left', icon: 'textLeft', label: '左对齐（Ctrl+L）' },
  { id: 'center', icon: 'textCenter', label: '居中（Ctrl+E）' },
  { id: 'right', icon: 'textRight', label: '右对齐（Ctrl+R）' },
];

const VALIGNS: readonly { id: TextVAlign; icon: IconName; label: string }[] = [
  { id: 'top', icon: 'valignTop', label: '顶端对齐' },
  { id: 'middle', icon: 'valignMiddle', label: '中部对齐' },
  { id: 'bottom', icon: 'valignBottom', label: '底端对齐' },
];

const LISTS: readonly { id: ListKind; icon: IconName; label: string }[] = [
  { id: 'bullet', icon: 'listBullet', label: '项目符号' },
  { id: 'number', icon: 'listNumber', label: '编号' },
];

/** 字体下拉框里"格式不统一"时的值 */
const MIXED = '';

/**
 * 文字格式：字体、字号、加粗斜体下划线删除线、颜色、对齐、项目符号和缩进、上下对齐、行距、字距、段后距。
 *
 * 没在打字时改整个元素（选中多个时一起改，显示的是第一个的值；表格里选了几格时只改这几格）；正在画面上打字时，
 * 字体到对齐、项目符号这几项改的是选中的字和所在的段落（显示的也是选中文字的格式），
 * 上下对齐、行距、字距、段后距始终是整个元素的。规则都在 actions/textFormat.ts。
 * 字号按 1080p 成片的像素显示（和 PowerPoint、设计软件的习惯一致），文档里存舞台单位。
 */
export function TextFormatSection({ slide, targets }: { slide: Slide; targets: TextHolder[] }) {
  const store = useEditorStore();
  const { look } = useSlideLook(slide);
  const session = useRichEditing();
  useTableSelection(); // 表格里选中的格子变了，显示的格式跟着变
  const editing = session && targets.some((o) => o.id === session.objectId) ? session : null;
  const first = editing ? targets.find((o) => o.id === editing.objectId)! : targets[0];
  const base = textStyleOf(first);
  const setStyle = (patch: Partial<TextStyle>, label: string, mergeKey?: string) => applyTextStyle(store, patch, label, mergeKey);
  /** 点了面板上的按钮以后，接着在画面上打字 */
  const after = (fn: () => void) => () => { fn(); editing?.controller.focus(); };

  // 显示的值：打字时是选中文字的，否则是整个元素的
  const f = editing?.state.format;
  const start = editing ? runStyle(base, editing.state.startFormat, look) : null;
  // 没在打字时：整个元素的样式（表格里选了几格时是这几格的）
  const whole = displayStyleOf(first, look);
  const font = editing ? (f!.font === 'mixed' ? MIXED : start!.font) : whole.font;
  const size = start ? start.size : whole.size;
  const color = start ? start.color : whole.color;
  const flagOn = (flag: FlagKey) => {
    if (!editing) return targets.every((o) => hasFlag(o, flag, look));
    const v = f![flag];
    if (v === 'mixed') return false;
    if (flag === 'bold') return runIsBold(base, { bold: v }, look);
    return v ?? (flag === 'strike' ? false : base[flag]);
  };
  const align = editing ? editing.state.paragraph.align ?? base.align : alignOf(first);
  const list = editing ? editing.state.paragraph.list ?? null : listKindOf(first);

  return (
    <PanelSection title={editing ? (editing.state.hasRange ? '文字（选中的字）' : '文字（接着输入的字）') : cellPart(first) ? '文字（选中的格子）' : '文字'}>
      <label className="field" htmlFor="text-font">
        <span>字体</span>
        <select id="text-font" value={font} onChange={(e) => setTextFormat(store, { font: e.target.value }, '换字体')}>
          {font === MIXED && <option value={MIXED} disabled>（多种字体）</option>}
          <optgroup label="跟随画面风格">
            {FONT_ROLES.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
          </optgroup>
          <optgroup label="指定字体">
            {FONTS.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
          </optgroup>
        </select>
      </label>

      <div className="tool-row">
        <div className="size-input" title="字号（像素，按 1080p 成片计）">
          <button type="button" className="icon-btn sm" aria-label="减小字号" title="减小字号（Ctrl+Shift+<）" onClick={after(() => stepFontSize(store, -1))}>−</button>
          <NumberInput value={unitsToPx(size)} digits={0} step={1}
            onChange={(px) => setTextFormat(store, { size: Math.min(TEXT_SIZE_MAX, Math.max(TEXT_SIZE_MIN, pxToUnits(px))) }, '字号', 'size')}
            onCommit={store.sealHistory} />
          <button type="button" className="icon-btn sm" aria-label="增大字号" title="增大字号（Ctrl+Shift+>）" onClick={after(() => stepFontSize(store, 1))}>+</button>
        </div>
        <div className="seg" role="group" aria-label="字形">
          {FLAGS.map((x) => {
            const on = flagOn(x.id);
            return (
              <button key={x.id} type="button" className={'seg-btn' + (on ? ' on' : '')} aria-pressed={on} title={x.label} aria-label={x.label}
                onClick={after(() => toggleTextFlag(store, x.id))}>
                <Icon name={x.icon} size={15} />
              </button>
            );
          })}
        </div>
      </div>

      <div className="tool-row">
        <ColorPicker label="文字颜色" slide={slide} value={color}
          onChange={(c, live) => c !== 'none' && setTextFormat(store, { color: c }, '文字颜色', live ? 'color' : undefined)} onCommit={store.sealHistory} />
        <div className="seg" role="radiogroup" aria-label="对齐">
          {ALIGNS.map((a) => (
            <button key={a.id} type="button" role="radio" aria-checked={align === a.id} className={'seg-btn' + (align === a.id ? ' on' : '')}
              title={a.label} aria-label={a.label} onClick={after(() => setTextAlign(store, a.id))}>
              <Icon name={a.icon} size={15} />
            </button>
          ))}
        </div>
      </div>

      <div className="tool-row">
        <div className="seg" role="group" aria-label="项目符号">
          {LISTS.map((l) => (
            <button key={l.id} type="button" className={'seg-btn' + (list === l.id ? ' on' : '')} aria-pressed={list === l.id}
              title={l.label} aria-label={l.label} onClick={after(() => setListKind(store, list === l.id ? null : l.id))}>
              <Icon name={l.icon} size={15} />
            </button>
          ))}
          <button type="button" className="seg-btn" title="减少缩进（Shift+Tab）" aria-label="减少缩进" onClick={after(() => indentText(store, -1))}>
            <Icon name="indentLess" size={15} />
          </button>
          <button type="button" className="seg-btn" title="增加缩进（Tab）" aria-label="增加缩进" onClick={after(() => indentText(store, 1))}>
            <Icon name="indentMore" size={15} />
          </button>
        </div>
        <div className="seg" role="radiogroup" aria-label="上下对齐">
          {VALIGNS.map((v) => (
            <button key={v.id} type="button" role="radio" aria-checked={base.valign === v.id} className={'seg-btn' + (base.valign === v.id ? ' on' : '')}
              title={v.label} aria-label={v.label} onClick={after(() => setStyle({ valign: v.id }, '上下对齐'))}>
              <Icon name={v.icon} size={15} />
            </button>
          ))}
        </div>
      </div>

      <SliderField id="text-lh" label="行距" min={LINE_HEIGHT_MIN} max={LINE_HEIGHT_MAX} step={0.05} value={base.lineHeight}
        format={(v) => v.toFixed(2)} onChange={(lineHeight) => setStyle({ lineHeight }, '行距', 'line-height')} onCommit={store.sealHistory} />
      <SliderField id="text-ps" label="段后距" min={0} max={PARA_SPACING_MAX} step={0.05} value={base.paraSpacing}
        format={(v) => v.toFixed(2)} onChange={(paraSpacing) => setStyle({ paraSpacing }, '段后距', 'para-spacing')} onCommit={store.sealHistory} />
      <SliderField id="text-ls" label="字距" min={SPACING_MIN} max={SPACING_MAX} step={0.01} value={base.spacing}
        format={(v) => `${Math.round(v * 100)}%`} onChange={(spacing) => setStyle({ spacing }, '字距', 'spacing')} onCommit={store.sealHistory} />
    </PanelSection>
  );
}
