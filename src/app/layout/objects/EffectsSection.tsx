import { useEffect, useRef, type CSSProperties } from 'react';
import type { ImageFilter, ImageObject, ShapeObject, Slide, TextEffect, TextObject } from '../../../core/model/types';
import type { ObjectPatch } from '../../../core/commands';
import {
  DEFAULT_GLASS, DEFAULT_GLOW, DEFAULT_INNER_SHADOW, EXTRUDE_DEPTH_MAX, FEATHER_MAX, FILTER_CONTROLS, GLOW_MAX, GLOW_SIZE_MAX,
  IMAGE_FILTER_PRESETS, INNER_SHADOW_MAX, METAL_TONES, OUTLINE_WIDTH_MAX, OUTLINE_WIDTH_MIN, TEXT_EFFECT_KINDS, TEXT_EFFECT_PRESETS,
  applyImageFilter, defaultTextEffect, findMetalTone, matchFilterPreset, matchTextEffectPreset, normalizeImageFilter, type FilterKey,
} from '../../../core/objects';
import { unitsToPx } from '../../../core/layout';
import { useEditorStore } from '../../state/EditorContext';
import { useSlideLook } from '../../state/useSlideLook';
import { patchSelection } from '../../actions/objects';
import { ColorPicker, type ColorChoice } from '../../ui/ColorPicker';
import { SliderField } from '../../ui/SliderField';
import { PanelSection } from '../../ui/PanelSection';

/**
 * 发布会质感（v1.16）：文字特效、形状效果、图片调色。都在"格式"标签里，按选中元素的种类显示；
 * 改动应用到所有选中的元素（种类不对的自动忽略），拖滑块合成一步撤销。
 */

const px = (v: number) => `${Math.round(unitsToPx(v))}px`;
const percent = (v: number) => `${Math.round(v * 100)}%`;
const deg = (v: number) => `${Math.round(v)}°`;
const signed = (v: number) => (v > 0 ? `+${Math.round(v * 100)}` : `${Math.round(v * 100)}`);

function useApply() {
  const store = useEditorStore();
  return {
    apply: (patch: ObjectPatch, label: string, mergeKey?: string) => patchSelection(store, patch, label, mergeKey),
    seal: store.sealHistory,
  };
}

function ColorRow({ slide, label, value, onChange, onCommit }: {
  slide: Slide; label: string; value: ColorChoice; onChange: (v: string, live?: boolean) => void; onCommit: () => void;
}) {
  return (
    <div className="field inline color-field">
      <span className="label">{label}</span>
      <ColorPicker label={label} slide={slide} value={value} onChange={(v, live) => v !== 'none' && onChange(v, live)} onCommit={onCommit} />
    </div>
  );
}

// ---------- 文字特效 ----------

/** 画廊里每种效果的小样："Aa" 用 CSS 模拟出大致的样子 */
function sampleStyle(e: TextEffect | undefined, color: (v: string) => string, text: string): CSSProperties {
  if (!e) return { color: text };
  switch (e.kind) {
    case 'gradient':
      return { backgroundImage: `linear-gradient(${e.angle + 90}deg, ${color(e.from)}, ${color(e.to)})`, WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent' };
    case 'metal': {
      const t = findMetalTone(e.tone)!;
      return { backgroundImage: `linear-gradient(180deg, ${t.stops.map(([at, c]) => `${c} ${at * 100}%`).join(', ')})`, WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent' };
    }
    case 'glow':
      return { color: text, textShadow: `0 0 6px ${color(e.color)}, 0 0 12px ${color(e.color)}` };
    case 'outline':
      return { color: 'transparent', WebkitTextStroke: `1.2px ${e.color ? color(e.color) : text}` };
    case 'extrude': {
      const a = (e.angle * Math.PI) / 180;
      const side = e.color ? color(e.color) : '#00000088';
      const layers = [1, 2, 3, 4].map((i) => `${(Math.cos(a) * i).toFixed(1)}px ${(Math.sin(a) * i).toFixed(1)}px 0 ${side}`);
      return { color: text, textShadow: layers.join(', ') };
    }
  }
}

export function TextEffectSection({ slide, object }: { slide: Slide; object: TextObject }) {
  const { apply, seal } = useApply();
  const { color } = useSlideLook(slide);
  const e = object.effect;
  const preset = matchTextEffectPreset(e);
  const set = (next: TextEffect | undefined, label = '文字特效', mergeKey?: string) => apply({ effect: next }, label, mergeKey);
  const tweak = <K extends TextEffect>(patch: Partial<K>, key: string) => e && set({ ...e, ...patch } as TextEffect, '调整文字特效', `text-effect-${key}`);
  const sampleText = color('heading');

  return (
    <PanelSection title="文字特效">
      <div className="effect-gallery" role="radiogroup" aria-label="文字特效">
        <button type="button" role="radio" aria-checked={!e} className={'effect-chip' + (!e ? ' on' : '')} onClick={() => set(undefined, '去掉文字特效')}>
          <span className="effect-sample" style={sampleStyle(undefined, color, sampleText)}>Aa</span>无
        </button>
        {TEXT_EFFECT_PRESETS.map((p) => (
          <button key={p.id} type="button" role="radio" aria-checked={preset?.id === p.id} title={p.label}
            className={'effect-chip' + (preset?.id === p.id ? ' on' : '')} onClick={() => set(p.effect)}>
            <span className="effect-sample" style={sampleStyle(p.effect, color, sampleText)}>Aa</span>{p.label}
          </button>
        ))}
      </div>
      {e && (
        <div className="sub-group">
          <label className="field compact" htmlFor="text-effect-kind">
            <span>效果</span>
            <select id="text-effect-kind" value={e.kind} onChange={(ev) => set(defaultTextEffect(ev.target.value as TextEffect['kind']))}>
              {TEXT_EFFECT_KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}
            </select>
          </label>
          {e.kind === 'gradient' && (
            <>
              <ColorRow slide={slide} label="起始色" value={e.from} onChange={(v, live) => set({ ...e, from: v }, '渐变颜色', live ? 'text-grad-from' : undefined)} onCommit={seal} />
              <ColorRow slide={slide} label="结束色" value={e.to} onChange={(v, live) => set({ ...e, to: v }, '渐变颜色', live ? 'text-grad-to' : undefined)} onCommit={seal} />
              <SliderField id="text-grad-angle" label="方向" min={0} max={359} step={1} value={e.angle} format={deg}
                onChange={(angle) => tweak({ angle }, 'angle')} onCommit={seal} />
            </>
          )}
          {e.kind === 'metal' && (
            <div className="chip-grid four" role="radiogroup" aria-label="金属">
              {METAL_TONES.map((t) => (
                <button key={t.id} type="button" role="radio" aria-checked={e.tone === t.id} className={'chip' + (e.tone === t.id ? ' on' : '')}
                  onClick={() => set({ kind: 'metal', tone: t.id }, '金属质感')}>{t.label}</button>
              ))}
            </div>
          )}
          {e.kind === 'glow' && (
            <>
              <ColorRow slide={slide} label="光的颜色" value={e.color} onChange={(v, live) => set({ ...e, color: v }, '发光颜色', live ? 'text-glow-color' : undefined)} onCommit={seal} />
              <SliderField id="text-glow-size" label="光晕" min={0.05} max={GLOW_SIZE_MAX} step={0.01} value={e.size} format={percent}
                onChange={(size) => tweak({ size }, 'size')} onCommit={seal} />
            </>
          )}
          {e.kind === 'outline' && (
            <>
              <ColorRow slide={slide} label="线的颜色" value={e.color ?? 'heading'} onChange={(v, live) => set({ ...e, color: v }, '镂空颜色', live ? 'text-outline-color' : undefined)} onCommit={seal} />
              <SliderField id="text-outline-width" label="线宽" min={OUTLINE_WIDTH_MIN} max={OUTLINE_WIDTH_MAX} step={0.005} value={e.width} format={percent}
                onChange={(width) => tweak({ width }, 'width')} onCommit={seal} />
            </>
          )}
          {e.kind === 'extrude' && (
            <>
              <SliderField id="text-extrude-depth" label="厚度" min={0.02} max={EXTRUDE_DEPTH_MAX} step={0.005} value={e.depth} format={percent}
                onChange={(depth) => tweak({ depth }, 'depth')} onCommit={seal} />
              <SliderField id="text-extrude-angle" label="方向" min={0} max={359} step={1} value={e.angle} format={deg}
                onChange={(angle) => tweak({ angle }, 'angle')} onCommit={seal} />
              <ColorRow slide={slide} label="侧面颜色" value={e.color ?? '#000000'} onChange={(v, live) => set({ ...e, color: v }, '立体侧面颜色', live ? 'text-extrude-color' : undefined)} onCommit={seal} />
            </>
          )}
          <p className="hint">大小以字号为单位：改字号时效果跟着等比变。</p>
        </div>
      )}
    </PanelSection>
  );
}

// ---------- 形状效果 ----------

export function ShapeEffectsSection({ slide, object }: { slide: Slide; object: ShapeObject }) {
  const { apply, seal } = useApply();
  const filled = object.fill !== 'none';
  const toggle = (on: boolean, patch: ObjectPatch, off: ObjectPatch, label: string) => apply(on ? patch : off, label);

  return (
    <PanelSection title="效果">
      {filled && (
        <>
          <label className="check">
            <input type="checkbox" checked={!!object.gradient}
              onChange={(e) => toggle(e.target.checked, { gradient: { to: '#ffffff', angle: 90 } }, { gradient: undefined }, e.target.checked ? '渐变填充' : '去掉渐变')} />
            渐变填充
          </label>
          {object.gradient && (
            <div className="sub-group">
              <ColorRow slide={slide} label="渐变到" value={object.gradient.to}
                onChange={(v, live) => apply({ gradient: { ...object.gradient!, to: v } }, '渐变颜色', live ? 'shape-grad-to' : undefined)} onCommit={seal} />
              <SliderField id="shape-grad-angle" label="方向" min={0} max={359} step={1} value={object.gradient.angle} format={deg}
                onChange={(angle) => apply({ gradient: { ...object.gradient!, angle } }, '渐变方向', 'shape-grad-angle')} onCommit={seal} />
            </div>
          )}
          <label className="check">
            <input type="checkbox" checked={!!object.glass}
              onChange={(e) => toggle(e.target.checked, { glass: DEFAULT_GLASS }, { glass: undefined }, e.target.checked ? '玻璃质感' : '去掉玻璃质感')} />
            玻璃质感
          </label>
          {object.glass !== undefined && (
            <div className="sub-group">
              <SliderField id="shape-glass" label="通透" min={0.05} max={1} step={0.01} value={object.glass} format={percent}
                onChange={(glass) => apply({ glass }, '玻璃通透', 'shape-glass')} onCommit={seal} />
              <p className="hint">放在图片、渐变背景或发光元素上面最好看。</p>
            </div>
          )}
        </>
      )}
      <label className="check">
        <input type="checkbox" checked={!!object.glow}
          onChange={(e) => toggle(e.target.checked, { glow: DEFAULT_GLOW }, { glow: undefined }, e.target.checked ? '发光边' : '去掉发光边')} />
        发光边
      </label>
      {object.glow && (
        <div className="sub-group">
          <ColorRow slide={slide} label="光的颜色" value={object.glow.color}
            onChange={(v, live) => apply({ glow: { ...object.glow!, color: v } }, '发光颜色', live ? 'shape-glow-color' : undefined)} onCommit={seal} />
          <SliderField id="shape-glow-size" label="范围" min={0.02} max={GLOW_MAX / 2} step={0.005} value={object.glow.size} format={px}
            onChange={(size) => apply({ glow: { ...object.glow!, size } }, '发光范围', 'shape-glow-size')} onCommit={seal} />
          <SliderField id="shape-glow-strength" label="强度" min={0.05} max={1} step={0.01} value={object.glow.strength} format={percent}
            onChange={(strength) => apply({ glow: { ...object.glow!, strength } }, '发光强度', 'shape-glow-strength')} onCommit={seal} />
        </div>
      )}
      {filled && (
        <>
          <label className="check">
            <input type="checkbox" checked={!!object.innerShadow}
              onChange={(e) => toggle(e.target.checked, { innerShadow: DEFAULT_INNER_SHADOW }, { innerShadow: undefined }, e.target.checked ? '内阴影' : '去掉内阴影')} />
            内阴影
          </label>
          {object.innerShadow && (
            <div className="sub-group">
              <ColorRow slide={slide} label="颜色" value={object.innerShadow.color}
                onChange={(v, live) => apply({ innerShadow: { ...object.innerShadow!, color: v } }, '内阴影颜色', live ? 'shape-inner-color' : undefined)} onCommit={seal} />
              <SliderField id="shape-inner-opacity" label="浓淡" min={0.05} max={1} step={0.01} value={object.innerShadow.opacity} format={percent}
                onChange={(opacity) => apply({ innerShadow: { ...object.innerShadow!, opacity } }, '内阴影浓淡', 'shape-inner-opacity')} onCommit={seal} />
              <SliderField id="shape-inner-blur" label="深度" min={0.02} max={INNER_SHADOW_MAX / 2} step={0.005} value={object.innerShadow.blur} format={px}
                onChange={(blur) => apply({ innerShadow: { ...object.innerShadow!, blur } }, '内阴影深度', 'shape-inner-blur')} onCommit={seal} />
            </div>
          )}
        </>
      )}
    </PanelSection>
  );
}

// ---------- 图片调色 ----------

/** 滤镜小样：用这张图片本身缩小后套上预设的调色（和画面上的算法一样） */
function FilterThumb({ src, filter }: { src: string; filter: ImageFilter }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let alive = true;
    const img = new Image();
    img.onload = () => {
      const c = ref.current;
      if (!alive || !c) return;
      const g = c.getContext('2d', { willReadFrequently: true })!;
      const k = Math.max(c.width / img.naturalWidth, c.height / img.naturalHeight);
      const w = img.naturalWidth * k, h = img.naturalHeight * k;
      g.drawImage(img, (c.width - w) / 2, (c.height - h) / 2, w, h);
      const data = g.getImageData(0, 0, c.width, c.height);
      applyImageFilter(data.data, filter);
      g.putImageData(data, 0, 0);
    };
    img.src = src;
    return () => { alive = false; };
  }, [src, filter]);
  return <canvas ref={ref} width={64} height={44} className="filter-thumb" aria-hidden="true" />;
}

export function ImageAdjustSection({ object }: { object: ImageObject }) {
  const { apply, seal } = useApply();
  const preset = matchFilterPreset(object.filter);
  const setValue = (key: FilterKey, v: number) => apply({ filter: normalizeImageFilter({ ...object.filter, [key]: v }) }, '图片调色', `image-filter-${key}`);

  return (
    <PanelSection title="调色">
      <div className="filter-gallery" role="radiogroup" aria-label="滤镜">
        {IMAGE_FILTER_PRESETS.map((p) => (
          <button key={p.id} type="button" role="radio" aria-checked={preset?.id === p.id} className={'filter-chip' + (preset?.id === p.id ? ' on' : '')}
            onClick={() => apply({ filter: normalizeImageFilter(p.filter) }, p.id === 'none' ? '去掉滤镜' : `滤镜：${p.label}`)}>
            <FilterThumb src={object.src} filter={p.filter} />
            <span>{p.label}</span>
          </button>
        ))}
      </div>
      {FILTER_CONTROLS.map((c) => (
        <SliderField key={c.key} id={`image-filter-${c.key}`} label={c.label} min={c.min} max={c.max} step={0.01}
          value={object.filter?.[c.key] ?? 0} format={signed} onChange={(v) => setValue(c.key, v)} onCommit={seal} />
      ))}
      <SliderField id="image-feather" label="柔化边缘" min={0} max={Math.min(FEATHER_MAX, Math.min(object.w, object.h) / 2)} step={0.005}
        value={object.feather ?? 0} format={px} onChange={(feather) => apply({ feather: feather || undefined }, '柔化边缘', 'image-feather')} onCommit={seal} />
    </PanelSection>
  );
}
