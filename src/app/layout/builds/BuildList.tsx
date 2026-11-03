import { useState, type DragEvent } from 'react';
import type { Build, BuildKind, BuildStart, Slide } from '../../../core/model/types';
import {
  BUILD_DELAY_MAX, BUILD_DURATION_MAX, BUILD_DURATION_MIN, BUILD_KINDS, BUILD_STARTS, buildDuration, findBuildPreset, presetsForItem, stepNumbers,
} from '../../../core/builds';
import { moveBuild, removeBuild, updateBuild } from '../../../core/commands';
import { objectIdOf, slideItems } from '../../../core/objects';
import { useEditor, useEditorStore } from '../../state/EditorContext';
import { previewBus } from '../../state/previewBus';
import { Icon, type IconName } from '../../ui/Icon';
import { NumberInput } from '../../ui/NumberInput';

export const KIND_ICONS: Record<BuildKind, IconName> = { enter: 'buildEnter', emphasis: 'star', exit: 'buildExit' };


/** 这个引用指的是视频吗（只有视频能选"播放视频"） */
const isVideoRef = (slide: Slide, ref: string) => {
  const id = objectIdOf(ref);
  return !!id && slide.objects?.some((o) => o.id === id && o.kind === 'video') === true;
};

/**
 * 点击动画列表（动画窗格的主体）：每一项一行——步号、种类、作用的东西、效果；点一下展开详细设置。
 * 可以拖动调整顺序。only 给了时只列作用在这个东西上的项（选中元素时的"点击动画"），步号仍按整页算。
 */
export function BuildList({ slide, only }: { slide: Slide; only?: string }) {
  const store = useEditorStore();
  const selection = useEditor((s) => s.selection);
  const [open, setOpen] = useState<string | null>(null);
  const [drag, setDrag] = useState<{ from: number; over: number } | null>(null);
  const builds = slide.builds ?? [];
  const steps = stepNumbers(builds);
  const labels = new Map(slideItems(slide).map((i) => [i.ref, i.label]));
  const rows = builds.map((b, i) => ({ b, i })).filter(({ b }) => !only || b.ref === only);
  if (!rows.length) return null;

  const onDrop = (e: DragEvent, to: number) => {
    e.preventDefault();
    if (drag && drag.from !== to) {
      store.dispatch(moveBuild(slide.id, drag.from, to));
      previewBus.replay();
    }
    setDrag(null);
  };

  return (
    <ol className="build-list" aria-label="点击动画">
      {rows.map(({ b, i }) => {
        const label = labels.get(b.ref);
        const expanded = open === b.id;
        // 每一步的第一项显示步号；第 0 步（翻页时自动播）显示"自动"
        const stepStart = i === 0 || steps[i] !== steps[i - 1];
        const cls = ['build-row', `kind-${b.kind}`, expanded && 'open', !label && 'stale', selection.includes(b.ref) && 'on',
          drag?.over === i && drag.from !== i && (drag.from < i ? 'drop-after' : 'drop-before')].filter(Boolean).join(' ');
        return (
          <li key={b.id} className={cls}
            draggable={!only && !expanded}
            onDragStart={(e) => { e.dataTransfer.effectAllowed = 'move'; setDrag({ from: i, over: i }); }}
            onDragOver={(e) => { if (!drag) return; e.preventDefault(); if (drag.over !== i) setDrag({ ...drag, over: i }); }}
            onDragEnd={() => setDrag(null)}
            onDrop={(e) => onDrop(e, i)}>
            <button type="button" className="build-head" aria-expanded={expanded} onClick={() => setOpen(expanded ? null : b.id)}>
              {!only && <Icon name="grip" size={14} className="build-grip" />}
              <span className={'build-step' + (stepStart ? '' : ' cont')} title={steps[i] ? `第 ${steps[i]} 次点击` : '翻到这一页时自动播放'}>
                {stepStart ? (steps[i] || '自动') : ''}
              </span>
              <Icon name={KIND_ICONS[b.kind]} size={14} className="build-kind" />
              <span className="build-text">
                <span className="build-target">{only ? BUILD_KINDS.find((k) => k.id === b.kind)!.label : label ?? '已删除的东西'}</span>
                <span className="build-meta">
                  {findBuildPreset(b.kind, b.preset)?.label}
                  {b.start !== 'click' && ` · ${BUILD_STARTS.find((s) => s.id === b.start)!.label}`}
                </span>
              </span>
              <Icon name="chevronDown" size={13} className="build-caret" />
            </button>
            {expanded && <BuildEditor slide={slide} build={b} index={i} count={builds.length} onRemoved={() => setOpen(null)} />}
          </li>
        );
      })}
    </ol>
  );
}

/** 一项的详细设置：种类、效果、开始方式、时长、延迟；上移、下移、删除 */
function BuildEditor({ slide, build, index, count, onRemoved }: { slide: Slide; build: Build; index: number; count: number; onRemoved: () => void }) {
  const store = useEditorStore();
  const set = (patch: Partial<Omit<Build, 'id' | 'ref'>>, replay = true) => {
    store.dispatch(updateBuild(slide.id, build.id, patch));
    if (replay) { store.sealHistory(); previewBus.replay(); }
  };
  const commit = () => { store.sealHistory(); previewBus.replay(); };
  const move = (to: number) => { store.dispatch(moveBuild(slide.id, index, to)); previewBus.replay(); };
  const id = (k: string) => `build-${build.id}-${k}`;

  return (
    <div className="build-editor">
      <div className="chip-grid three" role="radiogroup" aria-label="种类">
        {BUILD_KINDS.map((k) => (
          <button key={k.id} type="button" role="radio" aria-checked={build.kind === k.id} className={'chip' + (build.kind === k.id ? ' on' : '')}
            onClick={() => set({ kind: k.id })}>
            <Icon name={KIND_ICONS[k.id]} size={13} />{k.label}
          </button>
        ))}
      </div>
      <label className="field" htmlFor={id('preset')}>
        <span>效果</span>
        <select id={id('preset')} value={build.preset} onChange={(e) => set({ preset: e.target.value, easing: undefined })}>
          {presetsForItem(build.kind, isVideoRef(slide, build.ref)).map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
        </select>
      </label>
      <label className="field" htmlFor={id('start')}>
        <span>开始</span>
        <select id={id('start')} value={build.start} onChange={(e) => set({ start: e.target.value as BuildStart })}>
          {BUILD_STARTS.map((s) => <option key={s.id} value={s.id} title={s.hint}>{s.label}</option>)}
        </select>
      </label>
      <div className="row">
        <label className="field compact" htmlFor={id('duration')}>
          <span>时长（秒）</span>
          <NumberInput id={id('duration')} step={0.1} value={buildDuration(build)}
            onChange={(v) => set({ duration: Math.min(BUILD_DURATION_MAX, Math.max(BUILD_DURATION_MIN, v)) }, false)} onCommit={commit} />
        </label>
        <label className="field compact" htmlFor={id('delay')}>
          <span>延迟（秒）</span>
          <NumberInput id={id('delay')} step={0.1} value={build.delay ?? 0}
            onChange={(v) => set({ delay: Math.min(BUILD_DELAY_MAX, Math.max(0, v)) || undefined }, false)} onCommit={commit} />
        </label>
      </div>
      <div className="build-actions">
        <button type="button" className="icon-btn sm" title="提前" aria-label="提前" disabled={index === 0} onClick={() => move(index - 1)}><Icon name="arrowUp" size={14} /></button>
        <button type="button" className="icon-btn sm" title="推后" aria-label="推后" disabled={index === count - 1} onClick={() => move(index + 1)}><Icon name="arrowDown" size={14} /></button>
        <span className="spacer" />
        <button type="button" className="btn small ghost danger" onClick={() => { store.dispatch(removeBuild(slide.id, build.id)); onRemoved(); }}>
          <Icon name="trash" size={13} />删除
        </button>
      </div>
    </div>
  );
}
