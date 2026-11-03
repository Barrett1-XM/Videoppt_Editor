import { useEffect, useMemo, useRef, useState } from 'react';
import { findAll, replaceAll, replaceMatch, type FindMatch, type FindOptions } from '../../core/find';
import { objectRef } from '../../core/objects';
import { useDocument, useEditorStore } from '../state/EditorContext';
import { findPanel, type FindPanelState } from '../state/findPanel';
import { Icon } from '../ui/Icon';

/** 结果列表最多列这么多条（再多就只显示总数） */
const LIST_MAX = 200;

/**
 * 查找和替换：浮在画布右上角的小面板，边找边能看到画面。
 * 在整份演示里找（页面文字、列表的每一条、文本框、形状、表格、智能图示、图表标题、演讲备注），
 * 点结果跳到那一页并选中那个元素；替换一处或全部替换（一步撤销）。
 */
export function FindPanel({ state }: { state: FindPanelState }) {
  const store = useEditorStore();
  const doc = useDocument();
  const [query, setQuery] = useState('');
  const [replacement, setReplacement] = useState('');
  const [options, setOptions] = useState<FindOptions>({});
  const [current, setCurrent] = useState(0);
  const [note, setNote] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLOListElement>(null);

  // 打开（或已经开着又按了 Ctrl + F）时光标放到查找框，选中原来的字方便直接改
  useEffect(() => {
    input.current?.focus();
    input.current?.select();
  }, [state.focus]);

  const matches = useMemo(() => findAll(doc, query, options), [doc, query, options]);
  const index = matches.length ? Math.min(current, matches.length - 1) : -1;
  const active = index >= 0 ? matches[index] : null;

  useEffect(() => { setNote(''); }, [query, options]);
  useEffect(() => {
    listRef.current?.querySelector('.find-row.on')?.scrollIntoView({ block: 'nearest' });
  }, [index]);

  /** 跳到一处：选中那一页，是自由元素的话选中它 */
  const reveal = (m: FindMatch) => {
    store.select(m.slideId);
    const id = m.at.kind === 'object' || m.at.kind === 'diagram' || m.at.kind === 'chart-title' ? m.at.id : null;
    store.setSelection(id ? [objectRef(id)] : []);
  };
  const go = (i: number) => {
    if (!matches.length) return;
    const next = (i + matches.length) % matches.length;
    setCurrent(next);
    reveal(matches[next]);
  };
  const replaceOne = () => {
    if (!active) return;
    store.dispatch(replaceMatch(active, replacement));
    // 换掉以后这一处不再匹配，同一个序号就是下一处
    setNote('');
  };
  const replaceEvery = () => {
    const n = matches.length;
    if (!n) return;
    store.dispatch(replaceAll(query, replacement, options));
    setNote(`已替换 ${n} 处（可以撤销）`);
  };

  const flag = (key: keyof FindOptions) => setOptions((o) => ({ ...o, [key]: !o[key] }));

  return (
    <section className="find-panel" role="dialog" aria-label={state.replace ? '查找和替换' : '查找'}
      onKeyDown={(e) => {
        if (e.key === 'Escape') { e.stopPropagation(); findPanel.close(); }
      }}>
      <header className="find-head">
        <div className="find-tabs" role="tablist">
          <button role="tab" aria-selected={!state.replace} className={!state.replace ? 'on' : ''} onClick={() => findPanel.setReplace(false)}>查找</button>
          <button role="tab" aria-selected={state.replace} className={state.replace ? 'on' : ''} onClick={() => findPanel.setReplace(true)}>替换</button>
        </div>
        <button className="icon-btn" onClick={() => findPanel.close()} aria-label="关闭"><Icon name="close" size={16} /></button>
      </header>
      <div className="find-fields">
        <label className="find-input">
          <Icon name="search" size={14} />
          <input ref={input} type="text" value={query} placeholder="查找内容" aria-label="查找内容"
            onChange={(e) => { setQuery(e.target.value); setCurrent(0); }}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); go(e.shiftKey ? index - 1 : active ? index + 1 : 0); } }} />
          <span className="find-count">{query ? (matches.length ? `${index + 1} / ${matches.length}` : '没找到') : ''}</span>
        </label>
        {state.replace && (
          <label className="find-input">
            <Icon name="replace" size={14} />
            <input type="text" value={replacement} placeholder="替换为" aria-label="替换为"
              onChange={(e) => setReplacement(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); replaceOne(); } }} />
          </label>
        )}
        <div className="find-options">
          <label className="check"><input type="checkbox" checked={!!options.matchCase} onChange={() => flag('matchCase')} />区分大小写</label>
          <label className="check"><input type="checkbox" checked={!!options.wholeWord} onChange={() => flag('wholeWord')} />全字匹配</label>
        </div>
        <div className="find-actions">
          <button className="btn small ghost" disabled={!matches.length} onClick={() => go(index - 1)} title="上一处（Shift + 回车）"><Icon name="arrowUp" size={14} /></button>
          <button className="btn small ghost" disabled={!matches.length} onClick={() => go(active ? index + 1 : 0)} title="下一处（回车）"><Icon name="arrowDown" size={14} /></button>
          <span className="spacer" />
          {state.replace && (
            <>
              <button className="btn small" disabled={!active} onClick={replaceOne}>替换</button>
              <button className="btn small primary" disabled={!matches.length} onClick={replaceEvery}>全部替换</button>
            </>
          )}
        </div>
        {note && <p className="find-note">{note}</p>}
      </div>
      {query && matches.length > 0 && (
        <ol className="find-results" ref={listRef}>
          {matches.slice(0, LIST_MAX).map((m, i) => (
            <li key={`${m.slideId}:${JSON.stringify(m.at)}:${m.start}`}>
              <button className={'find-row' + (i === index ? ' on' : '')} onClick={() => { setCurrent(i); reveal(m); }}>
                <span className="find-where">第 {m.slideIndex + 1} 页 · {m.where}</span>
                <span className="find-text">{m.before && '…'}{m.before}<mark>{m.match}</mark>{m.after}{m.after && '…'}</span>
              </button>
            </li>
          ))}
          {matches.length > LIST_MAX && <li className="find-more">还有 {matches.length - LIST_MAX} 处没有列出</li>}
        </ol>
      )}
    </section>
  );
}
