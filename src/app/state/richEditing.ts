import { useSyncExternalStore } from 'react';
import type { ListKind, RunFormat, TextParagraph } from '../../core/model/types';
import type { CommonFormat, FlagKey } from '../../core/richtext';

/**
 * 正在画面上打字的富文本编辑框，给属性面板和快捷键用的"遥控器"。
 *
 * 打字的时候，属性面板里的加粗、颜色、字号、项目符号……改的是选中的那几个字（或光标处接着要打的字），
 * 而不是整个文本框；编辑框通过这里登记自己，面板通过这里调用它、读取选中文字的格式。
 * 不打字时这里是空的，面板改整个元素。
 */
export interface RichEditingState {
  /** 选中文字共同的格式（光标没选字时是接着打字会用的格式） */
  format: CommonFormat;
  /** 选中的第一个字的格式（格式不统一时，字号、字体、颜色显示它的） */
  startFormat: RunFormat;
  /** 选区经过的第一段的段落设置 */
  paragraph: Omit<TextParagraph, 'runs'>;
  /** 有没有选中文字（只有光标时格式改的是接着要打的字） */
  hasRange: boolean;
}

export interface RichEditingController {
  /** 给选中的文字改格式；值为 undefined 的字段恢复跟随元素 */
  format(patch: Partial<RunFormat>, label: string, mergeKey?: string): void;
  /** 加粗、斜体……：选中的全都有就去掉，否则加上 */
  toggle(flag: FlagKey): void;
  /** 选区经过的段落：项目符号 */
  setList(kind: ListKind | null): void;
  /** 选区经过的段落：缩进一级（+1）或减少一级（-1） */
  indent(dir: 1 | -1): void;
  /** 选区经过的段落：对齐（null = 跟随元素） */
  align(value: TextParagraph['align'] | null): void;
  /** 选中文字的字号放大 / 缩小一档 */
  stepSize(dir: 1 | -1): void;
  /** 把焦点还给编辑框（点了面板上的按钮之后接着打字） */
  focus(): void;
}

interface Session {
  /** 每次打开编辑框一个新的序号（注销时只注销自己） */
  token: number;
  /** 编辑的是哪个元素（自由元素 id） */
  objectId: string;
  controller: RichEditingController;
  state: RichEditingState;
}

let session: Session | null = null;
let nextToken = 1;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

export const richEditing = {
  get: () => session,
  /** 编辑框打开时登记，返回注销函数 */
  register(objectId: string, controller: RichEditingController, state: RichEditingState) {
    const token = nextToken++;
    session = { token, objectId, controller, state };
    notify();
    return () => {
      if (session?.token !== token) return;
      session = null;
      notify();
    };
  },
  /** 选区或内容变了，更新面板上显示的格式 */
  update(state: RichEditingState) {
    if (!session) return;
    session = { ...session, state };
    notify();
  },
  subscribe(fn: () => void) {
    listeners.add(fn);
    return () => { listeners.delete(fn); };
  },
};

export function useRichEditing(): Session | null {
  return useSyncExternalStore(richEditing.subscribe, richEditing.get);
}

/** 属性面板、格式工具栏所在的区域加上这个属性：在里面点按钮、输入数值时，画面上的文字编辑不会结束 */
export const TEXT_TOOLS_ATTR = 'data-text-tools';
export const isInTextTools = (el: Element | null) => !!el?.closest(`[${TEXT_TOOLS_ATTR}]`);
