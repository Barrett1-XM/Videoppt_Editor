import type { Slide, TextStyle } from '../../../core/model/types';
import { FONTS } from '../../../core/fonts';
import { FONT_ROLES, LINE_HEIGHT_MAX, LINE_HEIGHT_MIN, SPACING_MAX, SPACING_MIN, TEXT_SIZE_MAX, TEXT_SIZE_MIN, type TextAlign } from '../../../core/objects';
import { pxToUnits, unitsToPx } from '../../../core/layout';
import { useEditorStore } from '../../state/EditorContext';
import { useSlideLook } from '../../state/useSlideLook';
import { applyTextStyle, hasFlag, setTextAlign, stepFontSize, textStyleOf, toggleTextFlag, type TextFlag, type TextHolder } from '../../actions/textFormat';
import { ColorPicker } from '../../ui/ColorPicker';
import { NumberInput } from '../../ui/NumberInput';
import { SliderField } from '../../ui/SliderField';
import { PanelSection } from '../../ui/PanelSection';
import { Icon, type IconName } from '../../ui/Icon';

const FLAGS: readonly { id: TextFlag; icon: IconName; label: string }[] = [
  { id: 'bold', icon: 'bold', label: '加粗（Ctrl+B）' },
  { id: 'italic', icon: 'italic', label: '斜体（Ctrl+I）' },
  { id: 'underline', icon: 'underline', label: '下划线（Ctrl+U）' },
];

const ALIGNS: readonly { id: TextAlign; icon: IconName; label: string }[] = [
  { id: 'left', icon: 'textLeft', label: '左对齐（Ctrl+L）' },
  { id: 'center', icon: 'textCenter', label: '居中（Ctrl+E）' },
  { id: 'right', icon: 'textRight', label: '右对齐（Ctrl+R）' },
];

/**
 * 文字格式：字体、字号、加粗斜体下划线、颜色、对齐、行距、字距。选中多个时一起改，显示的是第一个的值。
 * 字号按 1080p 成片的像素显示（和 PowerPoint、设计软件的习惯一致），文档里存舞台单位。
 */
export function TextFormatSection({ slide, targets }: { slide: Slide; targets: TextHolder[] }) {
  const store = useEditorStore();
  const { look } = useSlideLook(slide);
  const s = textStyleOf(targets[0]);
  const set = (patch: Partial<TextStyle>, label: string, mergeKey?: string) => applyTextStyle(store, patch, label, mergeKey);

  return (
    <PanelSection title="文字">
      <label className="field" htmlFor="text-font">
        <span>字体</span>
        <select id="text-font" value={s.font} onChange={(e) => set({ font: e.target.value }, '换字体')}>
          <optgroup label="跟随画面风格">
            {FONT_ROLES.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
          </optgroup>
          <optgroup label="指定字体">
            {FONTS.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}
          </optgroup>
        </select>
      </label>

      <div className="tool-row">
        <div className="size-input" title="字号（像素，按 1080p 成片计）">
          <button type="button" className="icon-btn sm" aria-label="减小字号" title="减小字号（Ctrl+Shift+<）" onClick={() => stepFontSize(store, -1)}>−</button>
          <NumberInput value={unitsToPx(s.size)} digits={0} step={1}
            onChange={(px) => set({ size: Math.min(TEXT_SIZE_MAX, Math.max(TEXT_SIZE_MIN, pxToUnits(px))) }, '字号', 'size')}
            onCommit={store.sealHistory} />
          <button type="button" className="icon-btn sm" aria-label="增大字号" title="增大字号（Ctrl+Shift+>）" onClick={() => stepFontSize(store, 1)}>+</button>
        </div>
        <div className="seg" role="group" aria-label="字形">
          {FLAGS.map((f) => {
            const on = targets.every((o) => hasFlag(o, f.id, look));
            return (
              <button key={f.id} type="button" className={'seg-btn' + (on ? ' on' : '')} aria-pressed={on} title={f.label} aria-label={f.label}
                onClick={() => toggleTextFlag(store, f.id)}>
                <Icon name={f.icon} size={15} />
              </button>
            );
          })}
        </div>
      </div>

      <div className="tool-row">
        <ColorPicker label="文字颜色" slide={slide} value={s.color}
          onChange={(color, live) => color !== 'none' && set({ color }, '文字颜色', live ? 'color' : undefined)} onCommit={store.sealHistory} />
        <div className="seg" role="radiogroup" aria-label="对齐">
          {ALIGNS.map((a) => (
            <button key={a.id} type="button" role="radio" aria-checked={s.align === a.id} className={'seg-btn' + (s.align === a.id ? ' on' : '')}
              title={a.label} aria-label={a.label} onClick={() => setTextAlign(store, a.id)}>
              <Icon name={a.icon} size={15} />
            </button>
          ))}
        </div>
      </div>

      <SliderField id="text-lh" label="行距" min={LINE_HEIGHT_MIN} max={LINE_HEIGHT_MAX} step={0.05} value={s.lineHeight}
        format={(v) => v.toFixed(2)} onChange={(lineHeight) => set({ lineHeight }, '行距', 'line-height')} onCommit={store.sealHistory} />
      <SliderField id="text-ls" label="字距" min={SPACING_MIN} max={SPACING_MAX} step={0.01} value={s.spacing}
        format={(v) => `${Math.round(v * 100)}%`} onChange={(spacing) => set({ spacing }, '字距', 'spacing')} onCommit={store.sealHistory} />
    </PanelSection>
  );
}
