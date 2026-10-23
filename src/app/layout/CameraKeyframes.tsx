import type { CameraKey, CameraSpec, Slide, Vec3 } from '../../core/model/types';
import { setSlideCamera } from '../../core/commands';
import { resolvePace } from '../../core/motion';
import { useEditor, useEditorStore } from '../state/EditorContext';
import { stageStatus } from '../state/stageStatus';
import { previewBus } from '../state/previewBus';
import { NumberInput } from '../ui/NumberInput';
import { Icon } from '../ui/Icon';

const r2 = (v: number) => Math.round(v * 100) / 100;
const AXES = ['x', 'y', 'z'] as const;

/**
 * 高级：镜头关键帧。在画布上停到某个时刻，"在当前时间添加关键帧"会记下此刻的机位；
 * 之后可以逐个修改时间、位置、看向点和视角。至少两个关键帧时，镜头按关键帧平滑移动，代替预设。
 * 关键帧时间存的是动画时间（受整体节奏影响），这里按真实时间显示。
 */
export function CameraKeyframes({ slide, camera }: { slide: Slide; camera: CameraSpec | undefined }) {
  const store = useEditorStore();
  const pace = useEditor((s) => resolvePace(s.doc.theme.pace));
  const keys = camera?.keys ?? [];

  const save = (next: CameraKey[] | undefined, seal = true) => {
    const sorted = next && [...next].sort((a, b) => a.t - b.t);
    store.dispatch(setSlideCamera(slide.id, { preset: camera?.preset ?? 'static', ...camera, keys: sorted }));
    if (seal) { store.sealHistory(); previewBus.replay(); }
  };

  const capture = (t: number) => stageStatus.api()?.cameraAt(t) ?? null;

  /** 第一次：在开头和当前时刻各记一个（不到两个关键帧不生效），之后每次加一个 */
  const add = () => {
    const api = stageStatus.api();
    if (!api) return;
    const now = api.time();
    if (keys.length === 0) {
      const end = now > 0.5 ? now : Math.min(slide.duration, 3);
      const a = capture(0), b = capture(end);
      if (a && b) save([a, b]);
      return;
    }
    const k = capture(now);
    if (k && !keys.some((x) => Math.abs(x.t - k.t) < 0.05)) save([...keys, k]);
  };

  const patch = (i: number, p: Partial<CameraKey>, seal = false) => save(keys.map((k, j) => (j === i ? { ...k, ...p } : k)), seal);
  const setVec = (i: number, field: 'pos' | 'target', axis: number, v: number) => {
    const vec = [...keys[i][field]] as Vec3;
    vec[axis] = r2(v);
    patch(i, { [field]: vec });
  };

  return (
    <details className="advanced" open={keys.length > 0}>
      <summary>高级：镜头关键帧{keys.length ? `（${keys.length}）` : ''}</summary>
      <p className="hint">在画布上暂停到想要的时刻，点"添加关键帧"记下此刻的机位，再修改数值。两个以上关键帧时，镜头按它们平滑移动。</p>
      <ul className="key-list">
        {keys.map((k, i) => (
          <li className="key-item" key={i}>
            <div className="key-head">
              <strong className="key-index"><Icon name="keyframe" size={12} />{i + 1}</strong>
              <label className="field compact inline" htmlFor={`key-t-${i}`}>
                <span>时间</span>
                <NumberInput id={`key-t-${i}`} step={0.1} value={k.t / pace}
                  onChange={(t) => patch(i, { t: r2(Math.max(0, Math.min(slide.duration, t)) * pace) })}
                  onCommit={() => save(keys)} />
              </label>
              <span className="spacer" />
              <button className="link small" onClick={() => stageStatus.api()?.seek(k.t / pace)}>跳到</button>
              <button className="link small" title="用画布上当前时刻的机位替换" onClick={() => {
                const c = capture(stageStatus.api()?.time() ?? 0);
                if (c) patch(i, { pos: c.pos, target: c.target, fov: c.fov }, true);
              }}>取当前画面</button>
              <button className="icon-btn sm" aria-label={`删除关键帧 ${i + 1}`} title="删除"
                onClick={() => save(keys.length > 2 ? keys.filter((_, j) => j !== i) : undefined)}><Icon name="close" size={14} /></button>
            </div>
            {(['pos', 'target'] as const).map((field) => (
              <div className="vec" key={field}>
                <span>{field === 'pos' ? '位置' : '看向'}</span>
                {AXES.map((a, ai) => (
                  <NumberInput key={a} step={0.1} value={k[field][ai]} onChange={(v) => setVec(i, field, ai, v)} onCommit={() => save(keys)} />
                ))}
              </div>
            ))}
            <div className="vec">
              <span>视角</span>
              <NumberInput step={1} value={k.fov} onChange={(fov) => patch(i, { fov: Math.max(10, Math.min(100, fov)) })} onCommit={() => save(keys)} />
            </div>
          </li>
        ))}
      </ul>
      <div className="row gap">
        <button className="btn small" onClick={add}><Icon name="plus" size={13} />在当前时间添加关键帧</button>
        {keys.length > 0 && <button className="btn small ghost" onClick={() => save(undefined)}>清除全部</button>}
      </div>
    </details>
  );
}
