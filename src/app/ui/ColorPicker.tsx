import { useEffect, useRef, useState } from 'react';
import type { ColorValue, Slide } from '../../core/model/types';
import { PRESET_COLORS, THEME_COLORS, isHexColor } from '../../core/objects';
import { useSlideLook } from '../state/useSlideLook';
import { recentColors, useRecentColors } from '../state/recentColors';
import { pickColorFromScreen } from '../state/eyedropper';
import { useEditor } from '../state/EditorContext';
import { Icon } from './Icon';
import { useDismiss } from './useDismiss';

/** 颜色可以是具体色值、风格颜色名，有的地方还可以"无"（不填充） */
export type ColorChoice = ColorValue | 'none';

/**
 * 颜色选择：风格颜色（跟着画面风格、主题色变）、品牌色（演示设了品牌套件时）、常用色、最近用过的颜色、自定义。
 * 风格颜色按当前页的风格显示真实颜色。拖动自定义颜色时 live 为 true（调用方合并成一步撤销），松手时 onCommit。
 * "取色器"从屏幕（或画布）上吸一个颜色，比如让文字和图片里的颜色一致。
 */
export function ColorPicker({ label, value, slide, allowNone, onChange, onCommit }: {
  label: string;
  value: ColorChoice;
  slide: Pick<Slide, 'look'>;
  allowNone?: boolean;
  onChange: (v: ColorChoice, live?: boolean) => void;
  onCommit?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const { color } = useSlideLook(slide);
  const recent = useRecentColors();
  const brand = useEditor((s) => s.doc.brand);
  useDismiss(ref, open, () => setOpen(false));

  const shown = value === 'none' ? undefined : color(value);
  const pick = (v: ColorChoice) => {
    onChange(v);
    onCommit?.();
    setOpen(false);
  };
  const eyedrop = async () => {
    setOpen(false);
    const hex = await pickColorFromScreen();
    if (!hex) return;
    recentColors.add(hex);
    onChange(hex);
    onCommit?.();
  };
  const swatch = (v: ColorChoice, title: string, extra = '') => (
    <button key={v} type="button" className={'swatch' + extra + (v === value ? ' on' : '')} title={title} aria-label={title}
      style={v === 'none' ? undefined : { background: color(v) }} onClick={() => pick(v)} />
  );

  return (
    <div className="color-picker" ref={ref}>
      <button type="button" className={'color-trigger' + (open ? ' pressed' : '')} aria-label={label} title={label} aria-expanded={open}
        onClick={() => setOpen(!open)}>
        <span className={'swatch' + (shown ? '' : ' none')} style={shown ? { background: shown } : undefined} />
      </button>
      {open && (
        <div className="popover color-panel" role="dialog" aria-label={label}>
          <p className="popover-title">风格颜色</p>
          <div className="swatches">
            {allowNone && swatch('none', '无', ' none')}
            {THEME_COLORS.map((c) => swatch(c.id, `${c.label}（跟着风格变）`, ' theme'))}
          </div>
          {brand && (
            <>
              <p className="popover-title">品牌色{brand.name ? ` · ${brand.name}` : ''}</p>
              <div className="swatches">{brand.colors.map((c, i) => swatch(c, i === 0 ? `主色 ${c}` : c))}</div>
            </>
          )}
          <p className="popover-title">常用颜色</p>
          <div className="swatches">{PRESET_COLORS.map((c) => swatch(c, c))}</div>
          {recent.length > 0 && (
            <>
              <p className="popover-title">最近使用</p>
              <div className="swatches">{recent.map((c) => swatch(c, c))}</div>
            </>
          )}
          <div className="color-panel-foot">
            <CustomColor value={isHexColor(shown) ? shown : '#ffffff'} onInput={(v) => onChange(v, true)}
              onDone={(v) => { recentColors.add(v); onCommit?.(); }} />
            <button type="button" className="btn small ghost eyedropper-btn" title="取色器：从画面上吸一个颜色" onClick={() => void eyedrop()}>
              <Icon name="eyedropper" size={14} />取色
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * 系统取色器。React 的 onChange 在拖动时就会连续触发，"选定了"要听原生的 change 事件（关掉取色器时才触发），
 * 这时才记进"最近使用"、结束这一步撤销。
 */
function CustomColor({ value, onInput, onDone }: { value: string; onInput: (v: string) => void; onDone: (v: string) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    const el = ref.current!;
    const onChange = () => done.current(el.value.toLowerCase());
    el.addEventListener('change', onChange);
    return () => el.removeEventListener('change', onChange);
  }, []);
  return (
    <label className="custom-color">
      <input ref={ref} type="color" value={value} onChange={(e) => onInput(e.target.value.toLowerCase())} />
      自定义颜色…
    </label>
  );
}
