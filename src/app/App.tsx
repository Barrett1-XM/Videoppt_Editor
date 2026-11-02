import { useCallback, useEffect, useState } from 'react';
import { insertSlide, replaceDocument } from '../core/commands';
import { indexOfSlide } from '../core/model/queries';
import { useDocument, useEditorStore, useSelectedSlide } from './state/EditorContext';
import { useShortcuts } from './shortcuts/useShortcuts';
import { useClipboard } from './shortcuts/useClipboard';
import { saveProjectFile } from './actions/project';
import { Toolbar } from './layout/Toolbar';
import { SlidePanel } from './layout/SlidePanel';
import { Stage } from './stage/Stage';
import { Inspector } from './layout/Inspector';
import { NotesPane } from './layout/NotesPane';
import { StatusBar } from './layout/StatusBar';
import { AddSlideDialog } from './dialogs/AddSlideDialog';
import { OutlineDialog } from './dialogs/OutlineDialog';
import { ExportDialog } from './dialogs/ExportDialog';
import { MusicDialog } from './dialogs/MusicDialog';
import { TemplateGallery } from './dialogs/TemplateGallery';
import { FooterDialog } from './dialogs/FooterDialog';
import { dialogs, type DialogName } from './state/dialogs';
import { Presenter } from './presenter/Presenter';
import { PresenterConsole } from './presenter/PresenterConsole';
import type { PresentMode } from './layout/PresentButton';

/** 应用外壳：只负责布局和对话框开关，具体功能都在各自的组件里 */
export function App() {
  const store = useEditorStore();
  const doc = useDocument();
  const slide = useSelectedSlide();
  const [dialog, setDialog] = useState<DialogName | null>(null);
  useEffect(() => dialogs.onOpen(setDialog), []);
  const [show, setShow] = useState<{ start: number; console: boolean } | null>(null);

  const present = useCallback((mode: PresentMode = 'current') => {
    const { doc, selectedId } = store.getState();
    setShow({ start: mode === 'start' ? 0 : Math.max(0, indexOfSlide(doc, selectedId)), console: mode === 'console' });
  }, [store]);
  useShortcuts({ present, saveProject: () => { saveProjectFile(store.getState().doc).catch(() => {}); } }, dialog === null && show === null);
  useClipboard(dialog === null && show === null);

  return (
    <div className="app">
      <Toolbar onTemplates={() => setDialog('templates')} onOutline={() => setDialog('outline')} onMusic={() => setDialog('music')} onExport={() => setDialog('export')} onPresent={present} />
      <main className="workspace">
        <SlidePanel onAdd={() => setDialog('add')} />
        <section className="center">
          <Stage doc={doc} index={Math.max(0, indexOfSlide(doc, slide.id))} />
          <NotesPane slide={slide} />
        </section>
        <aside className="side"><Inspector /></aside>
      </main>
      <StatusBar />

      {dialog === 'add' && (
        <AddSlideDialog onClose={() => setDialog(null)} onPick={(effect) => { store.dispatch(insertSlide(effect, store.getState().selectedId)); setDialog(null); }} />
      )}
      {dialog === 'outline' && (
        <OutlineDialog accent={doc.theme.accent} onClose={() => setDialog(null)}
          onApply={(d) => { store.dispatch(replaceDocument(d, '从大纲生成')); setDialog(null); }} />
      )}
      {dialog === 'templates' && <TemplateGallery onClose={() => setDialog(null)} />}
      {dialog === 'music' && <MusicDialog onClose={() => setDialog(null)} />}
      {dialog === 'export' && <ExportDialog doc={doc} onClose={() => setDialog(null)} />}
      {dialog === 'footer' && <FooterDialog onClose={() => setDialog(null)} />}
      {show && !show.console && <Presenter doc={doc} start={show.start} onExit={() => setShow(null)} />}
      {show?.console && <PresenterConsole doc={doc} start={show.start} onExit={() => setShow(null)} />}
    </div>
  );
}
