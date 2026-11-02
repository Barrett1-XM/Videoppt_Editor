import type { Presentation } from '../model/types';
import type { Command } from '../commands/types';
import { History } from '../history/History';
import { findSlide } from '../model/queries';
import { expandGroups, hasItem, objectOfRef } from '../objects/items';

/**
 * 编辑器状态仓库：文档 + 选择 + 历史。
 * 界面只通过 dispatch(命令) 修改文档，通过 subscribe/getState 读取。
 * 不依赖 React——React 通过 useSyncExternalStore 接入（见 app/state）。
 */
export interface EditorState {
  doc: Presentation;
  selectedId: string | null;
  /**
   * 当前页里选中的东西（效果元素和自由元素的引用，见 core/objects/items.ts）。只是界面状态，不进撤销历史；
   * 切换页面时清空，不存在了的（换效果、删除、撤销）自动去掉。选中组合里的一个等于选中整组（进入了组合时除外，见 openGroup）。
   */
  selection: readonly string[];
  /**
   * 进入了哪个组合（像 PowerPoint 一样，选中组合后再点一下里面的元素）：这个组合里的元素可以单独选中、单独改。
   * 选择里有组合外的东西、或者什么都没选时自动退出。
   */
  openGroup: string | null;
  canUndo: boolean;
  canRedo: boolean;
  undoLabel?: string;
  redoLabel?: string;
  /** 每次文档变化 +1，便于外部判断"有没有改过" */
  revision: number;
}

type Snapshot = { doc: Presentation; selectedId: string | null };

const NONE: readonly string[] = Object.freeze([]);
const sameList = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((x, i) => x === b[i]);
type Listener = () => void;

export class EditorStore {
  private state: EditorState;
  private history = new History<Snapshot>();
  private listeners = new Set<Listener>();

  constructor(doc: Presentation) {
    this.state = this.compose(doc, doc.slides[0]?.id ?? null, NONE, null, 0);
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
    const items = cmd.selectItems?.(after);
    this.set(after, sel === undefined ? this.state.selectedId : sel, this.state.revision + 1, items ?? this.state.selection, this.state.openGroup);
  };

  select = (id: string | null) => {
    if (id === this.state.selectedId) return;
    this.history.seal();
    this.set(this.state.doc, id, this.state.revision, NONE);
  };

  /**
   * 选中当前页里的这些东西（空数组 = 取消选择）。openGroup 给出时进入这个组合，
   * 组合里的元素按单个选中；不给就退出组合，选中组合里的一个等于选中整组。
   */
  setSelection = (refs: readonly string[], openGroup: string | null = null) => {
    if (sameList(refs, this.state.selection) && openGroup === this.state.openGroup) return;
    this.history.seal();
    this.set(this.state.doc, this.state.selectedId, this.state.revision, refs, openGroup);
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
    this.set(s.doc, s.selectedId, this.state.revision + 1, this.state.selection, this.state.openGroup);
  }

  private set(doc: Presentation, selectedId: string | null, revision: number, items = this.state.selection, openGroup: string | null = null) {
    const prev = this.state;
    const next = this.compose(doc, selectedId, items, openGroup, revision);
    // 选择没变时沿用原数组，订阅选择的界面不会白白重画
    this.state = sameList(prev.selection, next.selection) ? { ...next, selection: prev.selection } : next;
    this.listeners.forEach((l) => l());
  }

  private compose(doc: Presentation, selectedId: string | null, items: readonly string[], openGroup: string | null, revision: number): EditorState {
    // 选择的页面不存在时（被删、撤销后）自动落到第一页
    const slide = findSlide(doc, selectedId) ?? doc.slides[0];
    const sel = slide?.id ?? null;
    // 选中的东西必须在这一页里；页面变了就清空
    const kept = slide && sel === selectedId ? items.filter((r) => hasItem(slide, r)) : NONE;
    // 只有选中的全是这个组合里的元素时才算在组合里
    const open = openGroup && kept.length && kept.every((r) => objectOfRef(slide!, r)?.group === openGroup) ? openGroup : null;
    const selection = kept.length ? expandGroups(slide!, kept, open) : NONE;
    const h = this.history;
    return {
      doc, selectedId: sel, selection, openGroup: open, revision,
      canUndo: h?.canUndo ?? false, canRedo: h?.canRedo ?? false,
      undoLabel: h?.undoLabel, redoLabel: h?.redoLabel,
    };
  }
}
