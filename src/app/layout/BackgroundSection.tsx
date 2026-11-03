import { isMasterSlideId } from '../../core/master';
import type { Slide, SlideBackground } from '../../core/model/types';
import { setSlideBackground } from '../../core/commands';
import { BACKGROUND_DIM_DEFAULT, BACKGROUND_DIM_MAX, defaultBackground } from '../../core/background';
import { readImageFile } from '../../services/platform/readImageFile';
import { useDocument, useEditorStore } from '../state/EditorContext';
import { ColorPicker } from '../ui/ColorPicker';
import { SliderField } from '../ui/SliderField';
import { PanelSection } from '../ui/PanelSection';
import { Icon } from '../ui/Icon';

/** 背景图片读进来的最长边：和 1080p 成片一样清楚 */
const BACKGROUND_IMAGE_SIDE = 1920;

const percent = (v: number) => `${Math.round(v * 100)}%`;

/**
 * 页面背景：跟随风格，或者纯色、渐变、图片。图片可以压暗（浅色风格上是提亮）、模糊，保证上面的字看得清；
 * 还可以关掉风格的背景装饰（粒子、光斑……），以及一键用到所有页面。
 */
export function BackgroundSection({ slide }: { slide: Slide }) {
  const store = useEditorStore();
  const doc = useDocument();
  const bg = slide.background;
  const seal = store.sealHistory;
  const set = (next: SlideBackground | undefined, mergeKey?: string) => store.dispatch(setSlideBackground([slide.id], next, mergeKey));
  /** 改当前背景的一部分（种类不变） */
  const patch = (p: Partial<SlideBackground>, mergeKey?: string) => bg && set({ ...bg, ...p } as SlideBackground, mergeKey);
  /** 换种类时保留"关掉装饰"的选择 */
  const keepDecor = (next: SlideBackground): SlideBackground => (bg?.decor === false ? { ...next, decor: false } : next);

  const pickImage = async (file: File | undefined) => {
    if (!file) return;
    const src = await readImageFile(file, BACKGROUND_IMAGE_SIDE);
    set(bg?.kind === 'image' ? { ...bg, src } : keepDecor({ kind: 'image', src, dim: BACKGROUND_DIM_DEFAULT }));
  };

  // 母版的背景本来就用在每一页上，不需要"应用到全部"
  const others = isMasterSlideId(slide.id) ? [] : doc.slides.filter((s) => s.id !== slide.id);
  const applyToAll = () => store.dispatch(setSlideBackground(doc.slides.map((s) => s.id), bg));

  const chip = (on: boolean, label: string, onClick?: () => void) => (
    <button type="button" role="radio" aria-checked={on} className={'chip' + (on ? ' on' : '')} onClick={onClick}>{label}</button>
  );

  return (
    <PanelSection title="背景">
      <div className="chip-grid" role="radiogroup" aria-label="背景">
        {chip(!bg, '跟随风格', () => set(undefined))}
        {chip(bg?.kind === 'color', '纯色', () => bg?.kind !== 'color' && set(keepDecor(defaultBackground('color'))))}
        {chip(bg?.kind === 'gradient', '渐变', () => bg?.kind !== 'gradient' && set(keepDecor(defaultBackground('gradient'))))}
        <label role="radio" aria-checked={bg?.kind === 'image'} className={'chip file-btn' + (bg?.kind === 'image' ? ' on' : '')}
          title={bg?.kind === 'image' ? '换一张图片' : '选一张图片当背景'}>
          图片
          <input type="file" accept="image/*" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; void pickImage(f); }} />
        </label>
      </div>

      {bg?.kind === 'color' && (
        <div className="field inline color-field">
          <span className="label">颜色</span>
          <ColorPicker label="背景颜色" slide={slide} value={bg.color}
            onChange={(c, live) => c !== 'none' && patch({ color: c }, live ? 'color' : undefined)} onCommit={seal} />
        </div>
      )}

      {bg?.kind === 'gradient' && (
        <>
          <div className="row">
            {(['from', 'to'] as const).map((end) => (
              <div key={end} className="field inline color-field">
                <span className="label">{end === 'from' ? '起点' : '终点'}</span>
                <ColorPicker label={end === 'from' ? '渐变起点颜色' : '渐变终点颜色'} slide={slide} value={bg[end]}
                  onChange={(c, live) => c !== 'none' && patch({ [end]: c }, live ? end : undefined)} onCommit={seal} />
              </div>
            ))}
            <button type="button" className="icon-btn sm" title="起点、终点对调" aria-label="起点、终点对调"
              onClick={() => patch({ from: bg.to, to: bg.from })}>
              <Icon name="replace" size={14} />
            </button>
          </div>
          <SliderField id="bg-angle" label="方向" min={0} max={345} step={15} value={bg.angle ?? 0} format={(v) => `${v}°`}
            onChange={(angle) => patch({ angle }, 'angle')} onCommit={seal} />
        </>
      )}

      {bg?.kind === 'image' && (
        <>
          <div className="bg-preview" style={{ backgroundImage: `url("${bg.src}")` }} />
          <SliderField id="bg-dim" label="压暗" min={0} max={BACKGROUND_DIM_MAX} step={0.01} value={bg.dim ?? 0} format={percent}
            onChange={(dim) => patch({ dim }, 'dim')} onCommit={seal} />
          <SliderField id="bg-blur" label="模糊" min={0} max={1} step={0.01} value={bg.blur ?? 0} format={percent}
            onChange={(blur) => patch({ blur }, 'blur')} onCommit={seal} />
        </>
      )}

      {bg && (
        <>
          <label className="check">
            <input type="checkbox" checked={bg.decor !== false} onChange={(e) => patch({ decor: e.target.checked ? undefined : false })} />
            保留风格的背景装饰（粒子、光斑……）
          </label>
          {others.length > 0 && (
            <button type="button" className="btn small block" onClick={applyToAll}>应用到全部 {doc.slides.length} 页</button>
          )}
        </>
      )}
      <p className="hint">
        {bg?.kind === 'image' ? '"压暗"盖上一层风格的底色：深色风格变暗，浅色风格变亮，上面的字更清楚。' : '文字颜色仍然跟着本页风格；背景选深色时，本页风格也选深色的。'}
      </p>
    </PanelSection>
  );
}
