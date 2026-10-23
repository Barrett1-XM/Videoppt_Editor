import type { CameraSpec, Slide } from '../../core/model/types';
import { setSlideCamera } from '../../core/commands';
import { CAMERA_MOVE_MIN, CAMERA_PRESETS, INTENSITY_MAX, findCameraPreset, resolveCamera } from '../../core/camera';
import { EffectCatalog } from '../../core/effects/catalog';
import { useEditorStore } from '../state/EditorContext';
import { previewBus } from '../state/previewBus';
import { useOutOfFrame } from '../state/stageStatus';

/** 滑块上的运镜时长上限（数据允许更长，但编辑器里 8 秒足够） */
const MOVE_SLIDER_MAX = 8;
/** "减小幅度"每次减少多少 */
const INTENSITY_STEP_DOWN = 0.25;

/**
 * 属性面板里的"镜头"：默认（模板设定的，或效果自带的），或 12 种运镜之一，再调幅度和运镜时长。
 * styled 是套用模板后的页面，用来显示"模板默认"；修改只写进页面自己的设置。
 */
export function CameraSection({ slide, styled }: { slide: Slide; styled: Slide }) {
  const store = useEditorStore();
  const outOfFrame = useOutOfFrame(slide.id);
  const spec = styled.camera;
  const cam = spec ? resolveCamera(spec) : undefined;
  const fromTemplate = !slide.camera && !!spec;
  const labels = Object.fromEntries(EffectCatalog.require(slide.effect).elements.map((e) => [e.key, e.label]));

  const set = (next: CameraSpec | undefined, replay = true) => {
    store.dispatch(setSlideCamera(slide.id, next));
    if (replay) {
      store.sealHistory();
      previewBus.replay();
    }
  };
  const commit = () => { store.sealHistory(); previewBus.replay(); };
  const patch = (p: Partial<CameraSpec>, replay = true) => spec && set({ ...spec, ...p }, replay);

  return (
    <>
      <div className="section-title">
        镜头{fromTemplate && <span className="inherited">模板默认</span>}
      </div>
      <div className="chip-grid">
        <button className={'chip' + (!slide.camera ? ' on' : '')} onClick={() => set(undefined)}
          title={fromTemplate ? '使用模板给这种页面设定的镜头' : '使用这个效果自带的镜头'}>默认</button>
        {CAMERA_PRESETS.map((p) => (
          <button key={p.id} className={'chip' + (slide.camera?.preset === p.id && !slide.camera.keys ? ' on' : '')} title={p.description}
            onClick={() => set({ preset: p.id, intensity: spec?.intensity, duration: spec?.duration })}>
            {p.label}
          </button>
        ))}
      </div>
      {cam && !cam.keys && <p className="muted small">{findCameraPreset(cam.preset)?.description}</p>}

      {cam?.keys && (
        <p className="muted small">
          正在使用高级模式里的 {cam.keys.length} 个镜头关键帧。{' '}
          <button className="link" onClick={() => patch({ keys: undefined })}>清除关键帧</button>
        </p>
      )}

      {cam && !cam.keys && cam.preset !== 'static' && (
        <>
          <label className="field inline" htmlFor="camera-intensity">
            <span className="label">幅度</span>
            <input id="camera-intensity" type="range" min={0} max={INTENSITY_MAX} step={0.05} value={cam.intensity}
              onChange={(e) => patch({ intensity: Number(e.target.value) }, false)} onPointerUp={commit} />
            <span className="num">{Math.round(cam.intensity * 100)}%</span>
          </label>
          {cam.preset !== 'drift' && (
            <label className="field inline" htmlFor="camera-duration">
              <span className="label">运镜</span>
              <input id="camera-duration" type="range" min={CAMERA_MOVE_MIN} max={MOVE_SLIDER_MAX} step={0.5} value={cam.duration}
                onChange={(e) => patch({ duration: Number(e.target.value) }, false)} onPointerUp={commit} />
              <span className="num">{cam.duration} 秒</span>
            </label>
          )}
        </>
      )}

      {outOfFrame.length > 0 && cam && (
        <div className="notice">
          <span>镜头运动时「{outOfFrame.map((k) => labels[k] ?? k).join('」「')}」会超出画面。</span>
          {cam.intensity > 0 && !cam.keys && (
            <button className="link" onClick={() => patch({ intensity: Math.max(0, cam.intensity - INTENSITY_STEP_DOWN) })}>减小幅度</button>
          )}
        </div>
      )}

    </>
  );
}
