import { useRef, useState } from 'react';
import { replaceDocument } from '../../core/commands';
import { samplePresentation } from '../../core/io/samples';
import { useEditorStore } from '../state/EditorContext';
import { dialogs } from '../state/dialogs';
import { openProjectFile, saveProjectFile } from '../actions/project';
import { Icon } from '../ui/Icon';
import { Popover } from '../ui/Popover';

/** 标题栏的"文件"菜单：新建、保存和打开工程文件、导入 PowerPoint、恢复示例 */
export function FileMenu() {
  const store = useEditorStore();
  const [open, setOpen] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [err, setErr] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const toggle = (v: boolean) => { setOpen(v); if (!v) { setConfirmReset(false); setErr(''); } };
  const close = () => toggle(false);

  return (
    <>
      <Popover label="文件" triggerClass="titlebar-btn" align="start" open={open} onOpenChange={toggle} trigger={<>文件<Icon name="chevronDown" size={12} /></>}>
        <div className="menu" role="menu">
          <button role="menuitem" onClick={() => { close(); dialogs.open('new'); }}>
            <Icon name="fileNew" />新建演示…
          </button>
          <div className="menu-sep" />
          <button role="menuitem" onClick={() => saveProjectFile(store.getState().doc).then(close).catch((e) => setErr(String(e.message || e)))}>
            <Icon name="save" />保存为工程文件<kbd>Ctrl+S</kbd>
          </button>
          <button role="menuitem" onClick={() => fileRef.current?.click()}>
            <Icon name="folder" />打开工程文件
          </button>
          <button role="menuitem" onClick={() => { close(); dialogs.open('import'); }}>
            <Icon name="fileImport" />导入 PowerPoint…
          </button>
          <div className="menu-sep" />
          <button role="menuitem" onClick={() => { close(); dialogs.open('save-template'); }}>
            <Icon name="bookmarkPlus" />存为模板…
          </button>
          <button role="menuitem" onClick={() => { close(); dialogs.open('templates'); }}>
            <Icon name="templates" />我的模板…
          </button>
          <div className="menu-sep" />
          {confirmReset ? (
            <button role="menuitem" className="danger" onClick={() => { store.dispatch(replaceDocument(samplePresentation(), '恢复示例')); close(); }}>
              <Icon name="reset" />确定替换当前内容？（可撤销）
            </button>
          ) : (
            <button role="menuitem" onClick={() => setConfirmReset(true)}><Icon name="reset" />恢复示例演示</button>
          )}
          {err && <div className="menu-err">{err}</div>}
        </div>
      </Popover>
      <input ref={fileRef} type="file" accept=".json,application/json" hidden onChange={async (e) => {
        const f = e.target.files?.[0];
        e.target.value = '';
        if (!f) return;
        try {
          store.dispatch(replaceDocument(await openProjectFile(f), '打开文件'));
          close();
        } catch (ex) { setErr(`无法打开：${(ex as Error).message}`); setOpen(true); }
      }} />
    </>
  );
}
