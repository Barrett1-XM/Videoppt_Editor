import type { LineCap, ShadowStyle, Slide, SlideObject, StrokeStyle } from '../../../core/model/types';
import type { ObjectPatch } from '../../../core/commands';
import { ICON_WEIGHT_MAX, ICON_WEIGHT_MIN, IMAGE_MASKS, SHADOW_BLUR_MAX, STROKE_MAX, findShape } from '../../../core/objects';
import { unitsToPx, pxToUnits } from '../../../core/layout';
import { useEditorStore } from '../../state/EditorContext';
import { patchSelection } from '../../actions/objects';
import { readImageFile } from '../../../services/platform/readImageFile';
import { ColorPicker, type ColorChoice } from '../../ui/ColorPicker';
import { SliderField } from '../../ui/SliderField';
import { PanelSection } from '../../ui/PanelSection';
import { Icon } from '../../ui/Icon';
import { ShapePreview } from '../../insert/previews';
import { startImageCrop } from '../../actions/image';

/** 打开描边、投影时的初始样子 */
const DEFAULT_STROKE: StrokeStyle = { color: 'heading', width: 0.02 };
const DEFAULT_SHADOW: ShadowStyle = { color: '#000000', opacity: 0.35, blur: 0.15, dx: 0, dy: 0.06 };

const DASHES: readonly { id: StrokeStyle['dash'] | 'solid'; label: string }[] = [
  { id: 'solid', label: '实线' },
  { id: 'dash', label: '虚线' },
  { id: 'dot', label: '点线' },
];

const CAPS: readonly { id: LineCap; label: string }[] = [
  { id: 'none', label: '无' },
  { id: 'arrow', label: '箭头' },
  { id: 'dot', label: '圆点' },
];

const px = (v: number) => `${Math.round(unitsToPx(v))}px`;
const percent = (v: number) => `${Math.round(v * 100)}%`;

/**
 * 外观：填充、描边、圆角、投影、透明度，以及线条端点、图标线宽、图片的显示方式、裁剪和形状。
 * 按第一个选中元素的种类显示；改动应用到所有选中的元素（不属于某种元素的设置会被自动忽略）。
 */
export function AppearanceSection({ slide, object }: { slide: Slide; object: SlideObject }) {
  const store = useEditorStore();
  const apply = (patch: ObjectPatch | ((o: SlideObject) => ObjectPatch | undefined), label: string, mergeKey?: string) =>
    patchSelection(store, patch, label, mergeKey);
  const seal = store.sealHistory;

  const strokeOf = (o: SlideObject): StrokeStyle | undefined => ('stroke' in o ? o.stroke : undefined);
  const stroke = strokeOf(object);
  const setStroke = (patch: Partial<StrokeStyle>, label: string, mergeKey?: string) =>
    apply((o) => ({ stroke: { ...(strokeOf(o) ?? DEFAULT_STROKE), ...patch } }), label, mergeKey);

  const shadow = 'shadow' in object ? object.shadow : undefined;
  const setShadow = (patch: Partial<ShadowStyle>, label: string, mergeKey?: string) =>
    apply((o) => ({ shadow: { ...(('shadow' in o && o.shadow) || DEFAULT_SHADOW), ...patch } }), label, mergeKey);

  const color = (label: string, value: ColorChoice, onPick: (v: ColorChoice, live?: boolean) => void, allowNone = false) => (
    <div className="field inline color-field">
      <span className="label">{label}</span>
      <ColorPicker label={label} slide={slide} value={value} allowNone={allowNone} onChange={onPick} onCommit={seal} />
    </div>
  );

  const strokeControls = (required: boolean) => (
    <>
      {!required && (
        <label className="check">
          <input type="checkbox" checked={!!stroke} onChange={(e) => apply({ stroke: e.target.checked ? DEFAULT_STROKE : undefined }, e.target.checked ? '添加描边' : '去掉描边')} />
          描边
        </label>
      )}
      {stroke && (
        <div className="sub-group">
          {color(required ? '颜色' : '描边色', stroke.color, (v, live) => v !== 'none' && setStroke({ color: v }, '描边颜色', live ? 'stroke-color' : undefined))}
          <SliderField id="stroke-width" label="粗细" min={pxToUnits(1)} max={STROKE_MAX / 2} step={0.001} value={stroke.width} format={px}
            onChange={(width) => setStroke({ width }, '描边粗细', 'stroke-width')} onCommit={seal} />
          <div className="chip-grid three" role="radiogroup" aria-label="线型">
            {DASHES.map((d) => {
              const on = (stroke.dash ?? 'solid') === d.id;
              return (
                <button key={d.id} type="button" role="radio" aria-checked={on} className={'chip' + (on ? ' on' : '')}
                  onClick={() => setStroke({ dash: d.id === 'solid' ? undefined : d.id }, '线型')}>{d.label}</button>
              );
            })}
          </div>
        </div>
      )}
    </>
  );

  const shadowControls = (
    <>
      <label className="check">
        <input type="checkbox" checked={!!shadow} onChange={(e) => apply({ shadow: e.target.checked ? DEFAULT_SHADOW : undefined }, e.target.checked ? '添加投影' : '去掉投影')} />
        投影
      </label>
      {shadow && (
        <div className="sub-group">
          {color('颜色', shadow.color, (v, live) => v !== 'none' && setShadow({ color: v }, '投影颜色', live ? 'shadow-color' : undefined))}
          <SliderField id="shadow-opacity" label="浓淡" min={0.05} max={1} step={0.01} value={shadow.opacity} format={percent}
            onChange={(opacity) => setShadow({ opacity }, '投影浓淡', 'shadow-opacity')} onCommit={seal} />
          <SliderField id="shadow-blur" label="模糊" min={0} max={SHADOW_BLUR_MAX / 2} step={0.005} value={shadow.blur} format={px}
            onChange={(blur) => setShadow({ blur }, '投影模糊', 'shadow-blur')} onCommit={seal} />
          <SliderField id="shadow-distance" label="距离" min={0} max={0.5} step={0.005} value={Math.hypot(shadow.dx, shadow.dy)} format={px}
            onChange={(d) => setShadow({ dx: 0, dy: d }, '投影距离', 'shadow-distance')} onCommit={seal} />
        </div>
      )}
    </>
  );

  const radiusSlider = (radius: number, max: number) => (
    <SliderField id="radius" label="圆角" min={0} max={max} step={0.005} value={Math.min(radius, max)} format={px}
      onChange={(r) => apply({ radius: r }, '圆角', 'radius')} onCommit={seal} />
  );

  let body;
  switch (object.kind) {
    case 'text':
    case 'table': // 表格的底色、线条在"表格"一节里，图表、图示的颜色在各自那一节里
    case 'chart':
    case 'diagram':
      body = null;
      break;
    case 'shape':
      body = (
        <>
          {color('填充', object.fill ?? 'accent', (v, live) => apply({ fill: v }, '填充颜色', live ? 'fill' : undefined), true)}
          {findShape(object.shape)?.rounded && radiusSlider(object.radius ?? 0, Math.min(object.w, object.h) / 2)}
          {strokeControls(false)}
          {shadowControls}
        </>
      );
      break;
    case 'line':
      body = (
        <>
          {strokeControls(true)}
          <div className="row">
            {(['start', 'end'] as const).map((end) => (
              <label key={end} className="field compact" htmlFor={`cap-${end}`}>
                <span>{end === 'start' ? '起点' : '终点'}</span>
                <select id={`cap-${end}`} value={object[end] ?? 'none'} onChange={(e) => apply({ [end]: e.target.value as LineCap }, '线条端点')}>
                  {CAPS.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
                </select>
              </label>
            ))}
          </div>
          {object.from || object.to ? (
            <p className="hint">
              {object.from && object.to ? '两端' : object.from ? '起点' : '终点'}接在元素上，元素移动时线跟着走。
              <button type="button" className="link" onClick={() => apply({ from: undefined, to: undefined }, '断开连接线')}>断开</button>
            </p>
          ) : (
            <p className="hint">把线头拖到形状、图片上就接上了，之后线会跟着它们走（按住 Alt 不接）。</p>
          )}
        </>
      );
      break;
    case 'image':
      body = (
        <>
          <div className="chip-grid three" role="radiogroup" aria-label="图片显示方式">
            {([['cover', '铺满裁切'], ['contain', '完整显示']] as const).map(([fit, label]) => {
              const on = (object.fit ?? 'cover') === fit;
              return <button key={fit} type="button" role="radio" aria-checked={on} className={'chip' + (on ? ' on' : '')}
                onClick={() => apply({ fit: fit === 'cover' ? undefined : fit }, '图片显示方式')}>{label}</button>;
            })}
          </div>
          <div className="row btn-row">
            <button type="button" className="btn small" disabled={object.locked} title="拖图片调整取景，拖框边裁掉不要的部分（也可以双击图片）"
              onClick={() => startImageCrop(store, slide.id, object)}>
              <Icon name="crop" size={14} />裁剪
            </button>
            <label className="btn small file-btn">
              <Icon name="replace" size={14} />替换图片
              <input type="file" accept="image/*" onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                // 新图片的构图和原来不同，裁剪位置不沿用
                if (f) apply({ src: await readImageFile(f), crop: undefined }, '替换图片');
              }} />
            </label>
          </div>
          <div className="field">
            <span className="label">形状</span>
            <div className="chip-grid five" role="radiogroup" aria-label="图片形状">
              {[undefined, ...IMAGE_MASKS].map((mask) => {
                const on = object.mask === mask;
                return (
                  <button key={mask ?? 'none'} type="button" role="radio" aria-checked={on} className={'chip icon-chip' + (on ? ' on' : '')}
                    title={mask ? findShape(mask)?.label : '矩形'} onClick={() => apply({ mask }, '图片形状')}>
                    <ShapePreview shape={mask ?? 'rect'} size={18} />
                  </button>
                );
              })}
            </div>
          </div>
          {!object.mask && radiusSlider(object.radius ?? 0, Math.min(object.w, object.h) / 2)}
          {strokeControls(false)}
          {shadowControls}
        </>
      );
      break;
    case 'video':
      body = (
        <>
          <div className="chip-grid three" role="radiogroup" aria-label="视频显示方式">
            {([['cover', '铺满裁切'], ['contain', '完整显示']] as const).map(([fit, label]) => {
              const on = (object.fit ?? 'cover') === fit;
              return <button key={fit} type="button" role="radio" aria-checked={on} className={'chip' + (on ? ' on' : '')}
                onClick={() => apply({ fit: fit === 'cover' ? undefined : fit }, '视频显示方式')}>{label}</button>;
            })}
          </div>
          {radiusSlider(object.radius ?? 0, Math.min(object.w, object.h) / 2)}
          {shadowControls}
        </>
      );
      break;
    case 'model':
      body = null;
      break;
    case 'icon':
      body = (
        <>
          {color('颜色', object.color ?? 'accent', (v, live) => v !== 'none' && apply({ color: v }, '图标颜色', live ? 'icon-color' : undefined))}
          <SliderField id="icon-weight" label="线宽" min={ICON_WEIGHT_MIN} max={ICON_WEIGHT_MAX} step={0.05} value={object.weight ?? 1}
            format={(v) => `${v.toFixed(1)}×`} onChange={(weight) => apply({ weight }, '图标线宽', 'icon-weight')} onCommit={seal} />
        </>
      );
      break;
  }

  return (
    <PanelSection title="外观">
      {body}
      <SliderField id="opacity" label="不透明" min={0.05} max={1} step={0.01} value={object.opacity ?? 1} format={percent}
        onChange={(opacity) => apply({ opacity }, '透明度', 'opacity')} onCommit={seal} />
    </PanelSection>
  );
}
