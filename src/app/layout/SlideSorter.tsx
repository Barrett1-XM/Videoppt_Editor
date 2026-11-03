import { useEffect, useMemo, useRef, useState, type DragEvent, type MouseEvent as ReactMouseEvent, type ReactNode } from 'react';
import type { Slide } from '../../core/model/types';
import { EffectCatalog } from '../../core/effects/catalog';
import { duplicateSlides, moveSlides, removeSlides, setSlidesDuration, setSlidesHidden, setSlidesLook, setSlidesTransition } from '../../core/commands';
import { totalDuration } from '../../core/model/queries';
import { sectionOfSlide, sectionRanges } from '../../core/sections';
import { TRANSITIONS } from '../../core/transitions/catalog';
import { LOOKS } from '../../core/looks';
import { useDocument, useEditor, useEditorStore } from '../state/EditorContext';
import { viewPrefs } from '../state/viewPrefs';
import { useThumbnails } from '../thumbnails/useThumbnails';
import { slidesMenu, startSectionAt } from '../actions/slides';
import { ContextMenu } from '../ui/ContextMenu';
import { Icon } from '../ui/Icon';
import { SectionHeader, useCollapsedSections } from './SectionHeader';

/** 没选的时候，下拉框里显示的占位 */
const KEEP = '';

/**
 * 页面浏览：所有页面排成网格（分了节就按节分组），看全局、调顺序、一次改很多页。
 *
 * 选择和文件管理器一样：点一下选中，Ctrl / ⌘ 点加选，Shift 点连选，Ctrl + A 全选；拖动挪位置（选了几页就一起挪）。
 * 上面的工具条对选中的页批量操作：隐藏、复制、删除、新的一节、转场、时长、画面风格，每个操作都是一步撤销。
 * 双击一页回到普通视图编辑它。
 */
export function SlideSorter({ onPresent }: { onPresent: (index: number) => void }) {
  const store = useEditorStore();
  const doc = useDocument();
  const current = useEditor((s) => s.selectedId);
  const thumbs = useThumbnails(doc);
  const folded = useCollapsedSections();
  const [picked, setPicked] = useState<readonly string[]>(() => (current ? [current] : []));
  const anchor = useRef<string | null>(current);
  const [drop, setDrop] = useState<{ id: string; after: boolean } | null>(null);
  const dragging = useRef<readonly string[]>([]);
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const root = useRef<HTMLDivElement>(null);

  // 删掉的页从选择里去掉；按页面顺序排好
  const order = useMemo(() => new Map(doc.slides.map((s, i) => [s.id, i])), [doc.slides]);
  const sel = useMemo(() => picked.filter((id) => order.has(id)).sort((a, b) => order.get(a)! - order.get(b)!), [picked, order]);
  const selSet = new Set(sel);
  const chosen = doc.slides.filter((s) => selSet.has(s.id));

  useEffect(() => { root.current?.focus(); }, []);

  const pick = (s: Slide, e: ReactMouseEvent) => {
    if (e.shiftKey && anchor.current && order.has(anchor.current)) {
      const [a, b] = [order.get(anchor.current)!, order.get(s.id)!].sort((x, y) => x - y);
      setPicked(doc.slides.slice(a, b + 1).map((x) => x.id));
    } else if (e.ctrlKey || e.metaKey) {
      setPicked(selSet.has(s.id) ? sel.filter((id) => id !== s.id) : [...sel, s.id]);
      anchor.current = s.id;
    } else {
      setPicked([s.id]);
      anchor.current = s.id;
    }
    store.select(s.id);
  };

  const open = (s: Slide) => {
    store.select(s.id);
    viewPrefs.set({ view: 'normal' });
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if ((e.target as HTMLElement).closest('input, select, textarea')) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') {
      e.preventDefault();
      e.stopPropagation();
      setPicked(doc.slides.map((s) => s.id));
    } else if ((e.key === 'Delete' || e.key === 'Backspace') && sel.length) {
      e.preventDefault();
      e.stopPropagation();
      store.dispatch(removeSlides(sel));
    } else if (e.key === 'Enter' && sel.length === 1) {
      const s = doc.slides[order.get(sel[0])!];
      if (s) open(s);
    }
  };

  // ---- 拖动排序 ----
  const onDragStart = (s: Slide, e: DragEvent) => {
    dragging.current = selSet.has(s.id) ? sel : [s.id];
    if (!selSet.has(s.id)) setPicked([s.id]);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', s.id);
  };
  const onDragOver = (s: Slide, e: DragEvent) => {
    if (!dragging.current.length) return;
    e.preventDefault();
    const b = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const after = e.clientX > b.left + b.width / 2;
    setDrop((d) => (d?.id === s.id && d.after === after ? d : { id: s.id, after }));
  };
  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    const ids = dragging.current;
    dragging.current = [];
    const target = drop;
    setDrop(null);
    if (!ids.length || !target) return;
    const i = order.get(target.id)!;
    const before = target.after ? doc.slides[i + 1]?.id ?? null : target.id;
    // 拖到某一节第一页的前面：放进这一节；拖到某一页后面：跟着那一页所在的节
    const section = sectionOfSlide(doc, target.id)?.section.id;
    store.dispatch(moveSlides(ids, before, { section: target.after ? undefined : section }));
  };
  const onDragEnd = () => { dragging.current = []; setDrop(null); };

  const card = (s: Slide, i: number) => (
    <div key={s.id}
      className={'sorter-card' + (selSet.has(s.id) ? ' on' : '') + (s.id === current ? ' current' : '') + (s.hidden ? ' hidden-slide' : '')
        + (drop?.id === s.id ? (drop.after ? ' drop-after' : ' drop-before') : '')}
      role="option" aria-selected={selSet.has(s.id)} tabIndex={-1}
      draggable onDragStart={(e) => onDragStart(s, e)} onDragOver={(e) => onDragOver(s, e)} onDrop={onDrop} onDragEnd={onDragEnd}
      onClick={(e) => pick(s, e)} onDoubleClick={() => open(s)}
      onContextMenu={(e) => {
        e.preventDefault();
        if (!selSet.has(s.id)) { setPicked([s.id]); anchor.current = s.id; store.select(s.id); }
        setMenu({ x: e.clientX, y: e.clientY });
      }}>
      <div className="thumb">
        {thumbs[s.id] ? <img src={thumbs[s.id]} alt="" draggable={false} /> : <div className="thumb-empty" />}
        {s.hidden && <span className="thumb-badge" title="隐藏的页：放映时跳过"><Icon name="eyeOff" size={12} /></span>}
      </div>
      <div className="sorter-meta">
        <span className="sorter-num">{i + 1}</span>
        <span className="sorter-name">{EffectCatalog.get(s.effect)?.name ?? s.effect}</span>
        <span className="sorter-time">{s.transition ? TRANSITIONS.find((t) => t.id === s.transition!.preset)?.label : ''} {s.duration}s</span>
      </div>
    </div>
  );

  const ranges = sectionRanges(doc);
  let body: ReactNode;
  if (!ranges.length) body = <div className="sorter-grid" role="listbox" aria-multiselectable>{doc.slides.map(card)}</div>;
  else {
    body = ranges.map((r) => (
      <section key={r.section.id} className="sorter-section">
        <SectionHeader section={r.section} count={r.to - r.from} />
        {!folded.has(r.section.id) && (
          <div className="sorter-grid" role="listbox" aria-multiselectable>{doc.slides.slice(r.from, r.to).map((s, k) => card(s, r.from + k))}</div>
        )}
      </section>
    ));
  }

  const ids = sel;
  const allHidden = chosen.length > 0 && chosen.every((s) => s.hidden);
  const same = <T,>(f: (s: Slide) => T) => (chosen.length && chosen.every((s) => f(s) === f(chosen[0])) ? f(chosen[0]) : undefined);
  const transition = same((s) => s.transition?.preset ?? KEEP);
  const look = same((s) => s.look ?? KEEP);
  const duration = same((s) => s.duration);

  return (
    <div className="sorter" ref={root} tabIndex={0} onKeyDown={onKeyDown} aria-label="页面浏览">
      <div className="sorter-bar" role="toolbar" aria-label="批量操作">
        <span className="sorter-count">{sel.length ? `已选 ${sel.length} 页` : '点选页面'} <span className="hint">共 {doc.slides.length} 页 · {Math.round(totalDuration(doc))} 秒</span></span>
        <button className="btn small ghost" disabled={!ids.length} onClick={() => store.dispatch(setSlidesHidden(ids, !allHidden))}>
          <Icon name={allHidden ? 'eye' : 'eyeOff'} size={14} />{allHidden ? '取消隐藏' : '隐藏'}
        </button>
        <button className="btn small ghost" disabled={!ids.length} onClick={() => store.dispatch(duplicateSlides(ids))}><Icon name="copy" size={14} />复制</button>
        <button className="btn small ghost" disabled={!ids.length || ids.length >= doc.slides.length} onClick={() => store.dispatch(removeSlides(ids))}><Icon name="trash" size={14} />删除</button>
        <button className="btn small ghost" disabled={!ids.length} onClick={() => startSectionAt(store, ids[0])} title="从选中的第一页开始新的一节"><Icon name="insert" size={14} />新的一节</button>
        <span className="sorter-sep" />
        <label className="sorter-field">转场
          <select value={transition ?? 'mixed'} disabled={!ids.length}
            onChange={(e) => store.dispatch(setSlidesTransition(ids, e.target.value ? { preset: e.target.value } : undefined))}>
            {transition === undefined && <option value="mixed" disabled>（不一样）</option>}
            <option value={KEEP}>默认</option>
            {TRANSITIONS.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
          </select>
        </label>
        <label className="sorter-field">时长
          <input type="number" min={1} max={60} step={0.5} disabled={!ids.length} value={duration ?? ''} placeholder="—"
            onChange={(e) => { const v = Number(e.target.value); if (v >= 1 && v <= 60) store.dispatch(setSlidesDuration(ids, v)); }} />秒
        </label>
        <label className="sorter-field">风格
          <select value={look ?? 'mixed'} disabled={!ids.length} onChange={(e) => store.dispatch(setSlidesLook(ids, e.target.value || undefined))}>
            {look === undefined && <option value="mixed" disabled>（不一样）</option>}
            <option value={KEEP}>跟随整份演示</option>
            {LOOKS.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}
          </select>
        </label>
        <span className="spacer" />
        <button className="btn small" onClick={() => viewPrefs.set({ view: 'normal' })}><Icon name="edit" size={14} />回到编辑</button>
      </div>
      <div className="sorter-body" onClick={(e) => { if (e.target === e.currentTarget) setPicked([]); }}>{body}</div>
      {menu && <ContextMenu x={menu.x} y={menu.y} entries={slidesMenu(store, sel, { present: onPresent })} onClose={() => setMenu(null)} />}
    </div>
  );
}
