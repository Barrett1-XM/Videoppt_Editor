import { useRef, useState } from 'react';
import { replaceDocument } from '../../core/commands';
import { samplePresentation } from '../../core/io/samples';
import { useEditorStore } from '../state/EditorContext';
import { openProjectFile, saveProjectFile } from '../actions/project';

export function FileMenu() {
  const store = useEditorStore();
  const [open, setOpen] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [err, setErr] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const close = () => { setOpen(false); setConfirmReset(false); setErr(''); };

  return (
    <div className="menu-wrap">
      <button className="btn ghost" onClick={() => (open ? close() : setOpen(true))}>文件 ▾</button>
      {open && (
        <div className="menu">
          <button onClick={() => saveProjectFile(store.getState().doc).then(close).catch((e) => setErr(String(e.message || e)))}>
            保存为工程文件 <kbd>Ctrl+S</kbd>
          </button>
          <button onClick={() => fileRef.current?.click()}>打开工程文件</button>
          {confirmReset ? (
            <button className="danger" onClick={() => { store.dispatch(replaceDocument(samplePresentation(), '恢复示例')); close(); }}>
              确定替换当前内容？（可撤销）
            </button>
          ) : (
            <button onClick={() => setConfirmReset(true)}>恢复示例演示</button>
          )}
          {err && <div className="menu-err">{err}</div>}
        </div>
      )}
      <input ref={fileRef} type="file" accept=".json,application/json" hidden onChange={async (e) => {
        const f = e.target.files?.[0];
        e.target.value = '';
        if (!f) return;
        try {
          store.dispatch(replaceDocument(await openProjectFile(f), '打开文件'));
          close();
        } catch (ex) { setErr(`无法打开：${(ex as Error).message}`); setOpen(true); }
      }} />
    </div>
  );
}
