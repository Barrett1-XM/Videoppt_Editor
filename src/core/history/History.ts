/**
 * 撤销/重做历史。保存的是"快照"（文档是不可变对象，快照几乎不占额外内存）。
 * 相同 mergeKey 且间隔很短的修改合并为一步，比如连续打字只撤销一次。
 */
export interface HistoryOptions {
  limit?: number;
  /** 合并窗口（毫秒） */
  mergeWindow?: number;
  now?: () => number;
}

export class History<T> {
  private past: { state: T; label: string }[] = [];
  private future: { state: T; label: string }[] = [];
  private lastKey: string | undefined;
  private lastTime = 0;
  private readonly limit: number;
  private readonly mergeWindow: number;
  private readonly now: () => number;

  constructor(o: HistoryOptions = {}) {
    this.limit = o.limit ?? 200;
    this.mergeWindow = o.mergeWindow ?? 1000;
    this.now = o.now ?? (() => Date.now());
  }

  /** 记录"修改前"的状态 */
  record(before: T, label: string, mergeKey?: string) {
    const t = this.now();
    const merge = mergeKey !== undefined && mergeKey === this.lastKey && t - this.lastTime < this.mergeWindow;
    if (!merge) {
      this.past.push({ state: before, label });
      if (this.past.length > this.limit) this.past.shift();
    }
    this.future = [];
    this.lastKey = mergeKey;
    this.lastTime = t;
  }

  undo(current: T): T | undefined {
    const e = this.past.pop();
    if (!e) return undefined;
    this.future.push({ state: current, label: e.label });
    this.lastKey = undefined;
    return e.state;
  }

  redo(current: T): T | undefined {
    const e = this.future.pop();
    if (!e) return undefined;
    this.past.push({ state: current, label: e.label });
    this.lastKey = undefined;
    return e.state;
  }

  /** 结束当前合并（例如输入框失去焦点） */
  seal() { this.lastKey = undefined; }
  clear() { this.past = []; this.future = []; this.lastKey = undefined; }

  get canUndo() { return this.past.length > 0; }
  get canRedo() { return this.future.length > 0; }
  get undoLabel() { return this.past.at(-1)?.label; }
  get redoLabel() { return this.future.at(-1)?.label; }
}
