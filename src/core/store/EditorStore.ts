import type { Presentation } from '../model/types';
import type { Command } from '../commands/types';
import { History } from '../history/History';
import { findSlide } from '../model/queries';

/**
 * 编辑器状态仓库：文档 + 选择 + 历史。
 * 界面只通过 dispatch(命令) 修改文档，通过 subscribe/getState 读取。
 * 不依赖 React——React 通过 useSyncExternalStore 接入（见 app/state）。
 */
export interface EditorState {
  doc: Presentation;
  selectedId: string | null;
  canUndo: boolean;
  canRedo: boolean;
  undoLabel?: string;
  redoLabel?: string;
  /** 每次文档变化 +1，便于外部判断"有没有改过" */
  revision: number;
}

type Snapshot = { doc: Presentation; selectedId: string | null };
type Listener = () => void;

export class EditorStore {
  private state: EditorState;
  private history = new History<Snapshot>();
  private listeners = new Set<Listener>();

  constructor(doc: Presentation) {
    this.state = this.compose(doc, doc.slides[0]?.id ?? null, 0);
  }

  getState = (): EditorState => this.state;

  subscribe = (fn: Listener) => {
    this.listeners.add(fn);
    return () => { this.listeners.delete(fn); };
  };

  dispatch = (cmd: Command) => {
    const before = this.state.doc;
    const after = cmd.run(before);
    if (after === before) return;
    this.history.record({ doc: before, selectedId: this.state.selectedId }, cmd.label, cmd.mergeKey);
    const sel = cmd.select?.(after, before);
    this.set(after, sel === undefined ? this.state.selectedId : sel, this.state.revision + 1);
  };

  select = (id: string | null) => {
    if (id === this.state.selectedId) return;
    this.history.seal();
    this.set(this.state.doc, id, this.state.revision);
  };

  undo = () => this.restore(this.history.undo(this.snapshot()));
  redo = () => this.restore(this.history.redo(this.snapshot()));
  /** 结束连续输入的合并，下一次修改单独成为一步撤销 */
  sealHistory = () => this.history.seal();

  /** 载入新文档且清空历史（例如启动时恢复草稿）。用户操作的"打开文件"请用 replaceDocument 命令。 */
  reset(doc: Presentation) {
    this.history.clear();
    this.set(doc, doc.slides[0]?.id ?? null, this.state.revision + 1);
  }

  private snapshot(): Snapshot { return { doc: this.state.doc, selectedId: this.state.selectedId }; }

  private restore(s: Snapshot | undefined) {
    if (!s) return;
    this.set(s.doc, s.selectedId, this.state.revision + 1);
  }

  private set(doc: Presentation, selectedId: string | null, revision: number) {
    this.state = this.compose(doc, selectedId, revision);
    this.listeners.forEach((l) => l());
  }

  private compose(doc: Presentation, selectedId: string | null, revision: number): EditorState {
    // 选择的页面不存在时（被删、撤销后）自动落到第一页
    const sel = findSlide(doc, selectedId) ? selectedId : doc.slides[0]?.id ?? null;
    const h = this.history;
    return {
      doc, selectedId: sel, revision,
      canUndo: h?.canUndo ?? false, canRedo: h?.canRedo ?? false,
      undoLabel: h?.undoLabel, redoLabel: h?.redoLabel,
    };
  }
}
