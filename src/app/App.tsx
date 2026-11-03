import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { insertSlide, replaceDocument } from '../core/commands';
import { indexOfSlide } from '../core/model/queries';
import { useDocument, useEditorStore, useSelectedSlide } from './state/EditorContext';
import { useShortcuts } from './shortcuts/useShortcuts';
import { useClipboard } from './shortcuts/useClipboard';
import { saveProjectFile } from './actions/project';
import { TitleBar } from './layout/TitleBar';
import { Ribbon } from './layout/Ribbon';
import { SlidePanel } from './layout/SlidePanel';
import { Stage } from './stage/Stage';
import { Inspector } from './layout/Inspector';
import { NotesPane } from './layout/NotesPane';
import { StatusBar } from './layout/StatusBar';
import { AddSlideDialog } from './dialogs/AddSlideDialog';
import { OutlineDialog } from './dialogs/OutlineDialog';
import { ImportDialog } from './dialogs/ImportDialog';
import { StagifyDialog } from './dialogs/StagifyDialog';
import { ExportDialog } from './dialogs/ExportDialog';
import { MusicDialog } from './dialogs/MusicDialog';
import { TemplateGallery } from './dialogs/TemplateGallery';
import { FooterDialog } from './dialogs/FooterDialog';
import { NewDeckDialog } from './dialogs/NewDeckDialog';
import { ShortcutsDialog } from './dialogs/ShortcutsDialog';
import { AiDeckDialog } from './ai/AiDeckDialog';
import { AiChartDialog } from './ai/AiChartDialog';
import { AiSettingsDialog } from './ai/AiSettingsDialog';
import { dialogs, type DialogName } from './state/dialogs';
import { useSlideAspect } from './state/useSlideAspect';
import { Presenter } from './presenter/Presenter';
import { PresenterConsole } from './presenter/PresenterConsole';
import type { PresentMode } from './layout/PresentButton';
import { SlideSorter } from './layout/SlideSorter';
import { FindPanel } from './dialogs/FindPanel';
import { findPanel, useFindPanel } from './state/findPanel';
import { useViewPrefs } from './state/viewPrefs';
import { isMasterSlideId, masterSlide } from '../core/master';
import { closeMasterView } from './actions/master';
import { MasterPanel } from './layout/MasterPanel';
import { BrandDialog } from './dialogs/BrandDialog';
import { SaveTemplateDialog } from './dialogs/SaveTemplateDialog';
import { Icon } from './ui/Icon';

/** 应用外壳：只负责布局和对话框开关，具体功能都在各自的组件里 */
export function App() {
  const store = useEditorStore();
  const doc = useDocument();
  const slide = useSelectedSlide();
  useSlideAspect(doc.aspect);
  const { view } = useViewPrefs();
  const find = useFindPanel();
  const [dialog, setDialog] = useState<DialogName | null>(null);
  // 从别的对话框里打开"AI 设置"时，设置完回到原来的对话框
  const current = useRef<DialogName | null>(null);
  const back = useRef<DialogName | null>(null);
  current.current = dialog;
  useEffect(() => dialogs.onOpen((name) => {
    back.current = name === 'ai-settings' && current.current !== 'ai-settings' ? current.current : null;
    setDialog(name);
  }), []);
  const [show, setShow] = useState<{ start: number; console: boolean } | null>(null);
  // 母版视图：选中的是母版这张虚拟页面（见 core/master）。画布画一份只有母版这一页的文档
  const inMaster = isMasterSlideId(slide.id);
  const masterDoc = useMemo(() => (inMaster ? { ...doc, slides: [masterSlide(doc)] } : null), [inMaster, doc]);
  useEffect(() => { if (inMaster && view === 'sorter') closeMasterView(store); }, [inMaster, view, store]);

  const present = useCallback((mode: PresentMode = 'current') => {
    const { doc, selectedId } = store.getState();
    setShow({ start: mode === 'start' ? 0 : Math.max(0, indexOfSlide(doc, selectedId)), console: mode === 'console' });
  }, [store]);
  useShortcuts({
    present,
    saveProject: () => { saveProjectFile(store.getState().doc).catch(() => {}); },
    showShortcuts: () => setDialog('shortcuts'),
    find: (replace) => findPanel.open(replace),
  }, dialog === null && show === null);
  useClipboard(dialog === null && show === null);

  return (
    <div className="app">
      <TitleBar onPresent={present} />
      <Ribbon />
      {view === 'sorter' ? (
        <main className="workspace sorter-view">
          <SlideSorter onPresent={(start) => setShow({ start, console: false })} />
        </main>
      ) : (
        <main className="workspace">
          {masterDoc ? <MasterPanel /> : <SlidePanel onAdd={() => setDialog('add')} />}
          <section className="center">
            {masterDoc && (
              <div className="master-banner" role="status">
                <Icon name="master" size={16} />
                <span><strong>正在编辑母版</strong>　这里放的东西会出现在每一页的最底层</span>
                <button type="button" className="btn small" onClick={() => closeMasterView(store)}>关闭母版视图</button>
              </div>
            )}
            {masterDoc ? <Stage doc={masterDoc} index={0} /> : <Stage doc={doc} index={Math.max(0, indexOfSlide(doc, slide.id))} />}
            {!masterDoc && <NotesPane slide={slide} />}
          </section>
          <aside className="side"><Inspector /></aside>
        </main>
      )}
      {find && show === null && <FindPanel state={find} />}
      <StatusBar />

      {dialog === 'add' && (
        <AddSlideDialog onClose={() => setDialog(null)} onPick={(effect) => { store.dispatch(insertSlide(effect, store.getState().selectedId)); setDialog(null); }} />
      )}
      {dialog === 'outline' && (
        <OutlineDialog accent={doc.theme.accent} onClose={() => setDialog(null)}
          onApply={(d) => { store.dispatch(replaceDocument(d, '从大纲生成')); setDialog(null); }} />
      )}
      {dialog === 'import' && <ImportDialog onClose={() => setDialog(null)} />}
      {dialog === 'stagify' && <StagifyDialog onClose={() => setDialog(null)} />}
      {dialog === 'new' && <NewDeckDialog onClose={() => setDialog(null)} />}
      {dialog === 'shortcuts' && <ShortcutsDialog onClose={() => setDialog(null)} />}
      {dialog === 'templates' && <TemplateGallery onClose={() => setDialog(null)} />}
      {dialog === 'music' && <MusicDialog onClose={() => setDialog(null)} />}
      {dialog === 'export' && <ExportDialog doc={doc} onClose={() => setDialog(null)} />}
      {dialog === 'footer' && <FooterDialog onClose={() => setDialog(null)} />}
      {dialog === 'brand' && <BrandDialog onClose={() => setDialog(null)} />}
      {dialog === 'save-template' && <SaveTemplateDialog onClose={() => setDialog(null)} />}
      {dialog === 'ai-deck' && <AiDeckDialog accent={doc.theme.accent} onClose={() => setDialog(null)} />}
      {dialog === 'ai-chart' && <AiChartDialog onClose={() => setDialog(null)} />}
      {dialog === 'ai-settings' && <AiSettingsDialog onClose={() => { setDialog(back.current); back.current = null; }} />}
      {show && !show.console && <Presenter doc={doc} start={show.start} onExit={() => setShow(null)} />}
      {show?.console && <PresenterConsole doc={doc} start={show.start} onExit={() => setShow(null)} />}
    </div>
  );
}
