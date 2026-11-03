import { useState } from 'react';
import type { ModelObject, Slide, VideoObject } from '../../../core/model/types';
import { createBuild, PLAY_PRESET, playBuildsOf } from '../../../core/builds';
import { addBuild, removeBuild, type ObjectPatch } from '../../../core/commands';
import {
  MODEL_PITCH_LIMIT, MODEL_SPIN_MAX, MODEL_DEFAULT_PITCH, MODEL_DEFAULT_YAW, VIDEO_MIN_LENGTH, formatMediaTime, objectRef, videoRange,
} from '../../../core/objects';
import type { EditorStore } from '../../../core/store/EditorStore';
import { useEditorStore } from '../../state/EditorContext';
import { previewBus } from '../../state/previewBus';
import { patchSelection } from '../../actions/objects';
import { readModelFile, readVideoFile } from '../../actions/media';
import { SliderField } from '../../ui/SliderField';
import { PanelSection } from '../../ui/PanelSection';
import { Icon } from '../../ui/Icon';

/**
 * 视频和 3D 模型（v1.16）的设置：在"格式"标签里，外观一节（圆角、投影、显示方式）的上面。
 */

const deg = (v: number) => `${Math.round(v)}°`;

/** 换文件的按钮：读文件出错时在下面显示原因 */
function ReplaceFile({ label, accept, read, onRead }: { label: string; accept: string; read: (f: File) => Promise<ObjectPatch>; onRead: (p: ObjectPatch) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return (
    <>
      <label className={'btn small file-btn' + (busy ? ' disabled' : '')}>
        <Icon name="replace" size={14} />{busy ? '正在读取…' : label}
        <input type="file" accept={accept} disabled={busy} onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f) return;
          setBusy(true);
          setError('');
          try { onRead(await read(f)); } catch (err) { setError((err as Error).message || String(err)); } finally { setBusy(false); }
        }} />
      </label>
      {error && <p className="form-error" role="alert">{error}</p>}
    </>
  );
}

/** 单击播放 = 动画窗格里有一项"播放视频"（加在整页序列的末尾）；自动播放 = 去掉这些项 */
function setClickPlay(store: EditorStore, slide: Slide, id: string, click: boolean) {
  const ref = objectRef(id);
  const existing = playBuildsOf(slide.builds, ref);
  if (click && !existing.length) store.dispatch({ ...addBuild(slide.id, createBuild(ref, 'emphasis', 'click', PLAY_PRESET)), label: '单击时播放视频' });
  if (!click) for (const b of existing) store.dispatch({ ...removeBuild(slide.id, b.id), label: '自动播放视频' });
  previewBus.replay();
}

export function VideoSection({ slide, object }: { slide: Slide; object: VideoObject }) {
  const store = useEditorStore();
  const apply = (patch: ObjectPatch, label: string, mergeKey?: string) => patchSelection(store, patch, label, mergeKey);
  const seal = store.sealHistory;
  const click = playBuildsOf(slide.builds, objectRef(object.id)).length > 0;
  const { start, end, span } = videoRange(object);
  const minGap = Math.min(VIDEO_MIN_LENGTH, object.length);

  return (
    <PanelSection title="视频" badge={formatMediaTime(object.length)}>
      <div className="chip-grid two" role="radiogroup" aria-label="开始播放">
        {([[false, '出现时自动播放'], [true, '单击时播放']] as const).map(([v, label]) => (
          <button key={label} type="button" role="radio" aria-checked={click === v} className={'chip' + (click === v ? ' on' : '')}
            onClick={() => setClickPlay(store, slide, object.id, v)}>{label}</button>
        ))}
      </div>
      {click && <p className="hint">放映时点到动画窗格里"播放视频"那一步才开始播，可以在动画标签里调整顺序。</p>}
      <div className="sub-title">裁剪</div>
      <SliderField id="video-start" label="从" min={0} max={Math.max(0, object.length - minGap)} step={0.1} value={start} format={formatMediaTime}
        onChange={(v) => apply({ trimStart: Math.min(v, end - minGap) }, '裁剪视频开头', 'video-start')} onCommit={seal} />
      <SliderField id="video-end" label="到" min={minGap} max={object.length} step={0.1} value={end} format={formatMediaTime}
        onChange={(v) => apply({ trimEnd: Math.max(v, start + minGap) }, '裁剪视频结尾', 'video-end')} onCommit={seal} />
      <p className="hint">播放 {formatMediaTime(span)}。{span > slide.duration && !object.loop ? `比这一页的时长（${slide.duration} 秒）长，自动翻页时会播不完。` : ''}</p>
      <label className="check">
        <input type="checkbox" checked={!!object.loop} onChange={(e) => apply({ loop: e.target.checked || undefined }, e.target.checked ? '循环播放' : '不循环')} />
        循环播放
      </label>
      <label className="check">
        <input type="checkbox" checked={!!object.muted} onChange={(e) => apply({ muted: e.target.checked || undefined }, e.target.checked ? '视频静音' : '视频出声')} />
        静音（放映时也不出声）
      </label>
      <div className="row btn-row">
        <ReplaceFile label="替换视频" accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov,.m4v"
          read={async (f) => { const v = await readVideoFile(f); return { src: v.src, length: v.length, poster: v.poster, trimStart: undefined, trimEnd: undefined }; }}
          onRead={(p) => apply(p, '替换视频')} />
      </div>
      <p className="hint">编辑时视频静音预览；放映时出声。导出 PDF、PowerPoint 时是封面图片。</p>
    </PanelSection>
  );
}

export function ModelSection({ object }: { object: ModelObject }) {
  const store = useEditorStore();
  const apply = (patch: ObjectPatch, label: string, mergeKey?: string) => patchSelection(store, patch, label, mergeKey);
  const seal = store.sealHistory;

  return (
    <PanelSection title="3D 模型">
      <SliderField id="model-yaw" label="转角" min={-180} max={180} step={1} value={object.yaw ?? MODEL_DEFAULT_YAW} format={deg}
        onChange={(yaw) => apply({ yaw }, '模型转角', 'model-yaw')} onCommit={seal} />
      <SliderField id="model-pitch" label="俯仰" min={-MODEL_PITCH_LIMIT} max={MODEL_PITCH_LIMIT} step={1} value={object.pitch ?? MODEL_DEFAULT_PITCH} format={deg}
        onChange={(pitch) => apply({ pitch }, '模型俯仰', 'model-pitch')} onCommit={seal} />
      <SliderField id="model-spin" label="自转" min={-MODEL_SPIN_MAX} max={MODEL_SPIN_MAX} step={1} value={object.spin ?? 0}
        format={(v) => (v ? `${Math.round(v)}°/秒` : '不转')} onChange={(spin) => apply({ spin: spin || undefined }, '模型自转', 'model-spin')} onCommit={seal} />
      <label className="check">
        <input type="checkbox" checked={object.ground !== false} onChange={(e) => apply({ ground: e.target.checked ? undefined : false }, '地面阴影')} />
        地面阴影
      </label>
      <div className="row btn-row">
        <ReplaceFile label={object.src ? '换一个模型' : '上传 .glb 模型'} accept=".glb,model/gltf-binary"
          read={async (f) => ({ src: await readModelFile(f) })} onRead={(p) => apply(p, '替换模型')} />
        {object.src && <button type="button" className="btn small ghost" onClick={() => apply({ src: '' }, '换成示意产品')}>用示意产品</button>}
      </div>
      <p className="hint">导出 PDF、PowerPoint 时是这个角度的图片；"不转"时放映也停在这个角度。</p>
    </PanelSection>
  );
}
