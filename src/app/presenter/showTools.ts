/**
 * 放映工具的状态：激光笔、画笔、黑屏 / 白屏、输入页码跳转、页面总览。
 *
 * 一场放映只有一份状态，几个画面（全屏放映、演讲者视图里的当前页、观众窗口）各自按它画出来，
 * 所以在演讲者视图里画的线、指的激光点，观众窗口里同步出现。坐标都是画面里的比例（0～1，左上角为原点），
 * 和画面实际多大无关。翻页时画的线自动清掉。
 */

export type ShowTool = 'none' | 'laser' | 'pen';
export type BlankScreen = 'black' | 'white' | null;
export type ScreenPoint = [number, number];

export interface PenStroke {
  points: ScreenPoint[];
}

/** 画笔的颜色和粗细（占画面宽度的比例） */
export const PEN_COLOR = '#ff3b30';
export const PEN_WIDTH = 0.0045;
/** 页码最多几位 */
const JUMP_DIGITS = 4;

export class ShowTools {
  tool: ShowTool = 'none';
  blank: BlankScreen = null;
  strokes: PenStroke[] = [];
  /** 激光点的位置；不在画面上时为 null */
  laser: ScreenPoint | null = null;
  /** 正在输入的页码（按数字键，回车跳过去） */
  jump = '';
  overview = false;
  private readonly listeners = new Set<() => void>();

  onChange(fn: () => void) {
    this.listeners.add(fn);
    return () => { this.listeners.delete(fn); };
  }

  private changed() {
    this.listeners.forEach((l) => l());
  }

  /** 选一个工具；再选一次同一个就放下 */
  toggleTool(tool: Exclude<ShowTool, 'none'>) {
    this.setTool(this.tool === tool ? 'none' : tool);
  }

  setTool(tool: ShowTool) {
    if (tool === this.tool) return;
    this.tool = tool;
    if (tool !== 'laser') this.laser = null;
    this.changed();
  }

  /** 黑屏 / 白屏；再按一次回到画面 */
  toggleBlank(kind: Exclude<BlankScreen, null>) {
    this.blank = this.blank === kind ? null : kind;
    this.changed();
  }

  unblank() {
    if (!this.blank) return;
    this.blank = null;
    this.changed();
  }

  setLaser(p: ScreenPoint | null) {
    if (this.tool !== 'laser' && p) return;
    if (p === this.laser || (p && this.laser && p[0] === this.laser[0] && p[1] === this.laser[1])) return;
    this.laser = p;
    this.changed();
  }

  beginStroke(p: ScreenPoint) {
    this.strokes = [...this.strokes, { points: [p] }];
    this.changed();
  }

  extendStroke(p: ScreenPoint) {
    const last = this.strokes[this.strokes.length - 1];
    if (!last) return;
    last.points.push(p);
    this.changed();
  }

  /** 擦掉这一页画的所有线 */
  clearInk() {
    if (!this.strokes.length) return;
    this.strokes = [];
    this.changed();
  }

  typeDigit(d: string) {
    this.jump = (this.jump + d).slice(-JUMP_DIGITS);
    this.changed();
  }

  /** 取出输入的页码（从 1 开始）并清空；没有输入时返回 null */
  takeJump(): number | null {
    if (!this.jump) return null;
    const n = Number(this.jump);
    this.jump = '';
    this.changed();
    return n;
  }

  cancelJump() {
    if (!this.jump) return;
    this.jump = '';
    this.changed();
  }

  setOverview(open: boolean) {
    if (open === this.overview) return;
    this.overview = open;
    this.changed();
  }
}

/** 放映中的按键说明（快捷键一览里列出来；按键写法同快捷键表） */
export const SHOW_KEY_ROWS: readonly { label: string; keys: string }[] = [
  { label: '放映中：下一步（有点击动画先播动画）', keys: 'arrowright' },
  { label: '放映中：上一步', keys: 'arrowleft' },
  { label: '放映中：跳到第几页', keys: '0-9+enter' },
  { label: '放映中：所有页面', keys: 'g' },
  { label: '放映中：激光笔', keys: 'l' },
  { label: '放映中：画笔', keys: 'p' },
  { label: '放映中：擦掉画的线', keys: 'e' },
  { label: '放映中：黑屏', keys: 'b' },
  { label: '放映中：白屏', keys: 'w' },
];

/** 放映工具的快捷键要用到的放映操作 */
export interface ShowNavigation {
  count: number;
  goTo(index: number): void;
}

/**
 * 放映工具的快捷键，先于翻页键处理。返回 true 表示这个按键已经处理（调用方不再翻页、不再退出）。
 * L 激光笔、P 画笔、E 擦掉、B 或 . 黑屏、W 或 , 白屏、G 页面总览、数字 + 回车跳到那一页；
 * Esc 先放下工具、回到画面、关掉总览，都没有时才交给调用方（退出放映）。
 * 黑屏、白屏时按翻页键只回到画面，不翻页（和 PowerPoint 一样）。
 */
export function handleToolKey(e: KeyboardEvent, tools: ShowTools, nav: ShowNavigation, isTurnKey: boolean): boolean {
  if (e.ctrlKey || e.metaKey || e.altKey) return false;
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (/^[0-9]$/.test(k)) { tools.typeDigit(k); return true; }
  if (k === 'Enter' && tools.jump) {
    const n = tools.takeJump()!;
    if (n >= 1 && n <= nav.count) nav.goTo(n - 1);
    return true;
  }
  if (k === 'Escape') {
    if (tools.jump) tools.cancelJump();
    else if (tools.overview) tools.setOverview(false);
    else if (tools.blank) tools.unblank();
    else if (tools.tool !== 'none') tools.setTool('none');
    else return false;
    return true;
  }
  if (tools.blank && isTurnKey) { tools.unblank(); return true; }
  switch (k) {
    case 'l': tools.toggleTool('laser'); return true;
    case 'p': tools.toggleTool('pen'); return true;
    case 'e': tools.clearInk(); return true;
    case 'b': case '.': tools.toggleBlank('black'); return true;
    case 'w': case ',': tools.toggleBlank('white'); return true;
    case 'g': case '-': tools.setOverview(!tools.overview); return true;
    default: return false;
  }
}
