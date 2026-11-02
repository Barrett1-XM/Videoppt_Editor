import { useEffect, useLayoutEffect, useRef, type CSSProperties } from 'react';
import type { ListKind, RichText, RunFormat } from '../../../core/model/types';
import type { LookDef } from '../../../core/looks';
import { runIsBold, runStyle, type ResolvedTextStyle } from '../../../core/objects';
import {
  FORMAT_KEYS, LIST_LEVELS, commonFormat, deleteRange, formatAt, formatParagraphs, formatRange, locate, paragraphStart, patchFormat,
  replaceRange, sameRich, splitParagraph, textLength, type FlagKey,
} from '../../../core/richtext';
import { nextFontSize } from '../../actions/textFormat';
import { isInTextTools, richEditing, type RichEditingController, type RichEditingState } from '../../state/richEditing';
import { domMatches, offsetAtPoint, readDom, readSelection, renderDom, writeSelection, type DomStyle } from './dom';

/**
 * 画面上直接编辑富文本的输入框：和画面里的字同字体、同字号、同颜色、同角度，盖在文字的位置上。
 *
 * 内容以富文本为准，输入框只是它的"显示"：打字、删除、回车、粘贴都先改富文本，再把输入框整个重画、
 * 把光标放回去，所以浏览器自作主张插入的标签不会混进文档。只有输入法（拼音）打字时浏览器必须直接改输入框，
 * 打完以后再从输入框读回富文本。
 *
 * 选中文字改格式（属性面板、Ctrl+B……）通过 richEditing 登记的遥控器进来；只有光标、没选字时，
 * 格式记作"接着要打的字的格式"，打下一个字时用上。
 */
export interface RichTextEditorProps {
  /** 编辑的是哪个元素（属性面板据此知道在编辑谁） */
  objectId: string;
  value: RichText;
  base: ResolvedTextStyle;
  look: LookDef;
  color(value: string): string;
  /** 文字区：中心（像素，画布坐标）、宽高、角度（弧度）、每个舞台单位多少像素 */
  center: [number, number];
  width: number;
  height: number;
  angle: number;
  k: number;
  opacity: number;
  /** 打开时全选（刚插入的文本框，直接打字就替换掉示例文字） */
  selectAll: boolean;
  /** 内容变了：label 是撤销记录的名字；mergeKey 相同的连续修改合并成一步撤销 */
  onChange(rt: RichText, label: string, mergeKey?: string): void;
  /** 结束编辑（Esc、点了别处） */
  onFinish(): void;
  onUndo(): void;
  onRedo(): void;
  /** 开始时把光标放在浏览器窗口里的这一点（鼠标点的位置）；没有 = 按 selectAll 全选或放在最后 */
  caret?: [number, number];
  /** Tab / Shift+Tab：返回 true 表示调用方处理了（表格跳到下一格），否则用来调整缩进 */
  onTab?(dir: 1 | -1): boolean;
  /** 光标在开头按 ↑ ←、在末尾按 ↓ →：返回 true 表示调用方处理了（表格跳到相邻的格子） */
  onLeave?(dir: LeaveDirection): boolean;
  /** 粘贴纯文字：返回 true 表示调用方处理了（表格把一块表格数据铺进格子里） */
  onPasteText?(text: string): boolean;
}

export type LeaveDirection = 'up' | 'down' | 'left' | 'right';

const LIST_MAX_LEVEL = LIST_LEVELS - 1;

/** 光标前（后）一个"字"的位置：表情、带声调的字母这类由好几个编码组成的字整个算一个 */
function graphemeStep(text: string, at: number, dir: 1 | -1): number {
  const Seg = (Intl as unknown as { Segmenter?: new (l?: string, o?: { granularity: string }) => { segment(s: string): Iterable<{ index: number }> } }).Segmenter;
  if (!Seg) return Math.max(0, Math.min(text.length, at + dir));
  const bounds = [...new Seg(undefined, { granularity: 'grapheme' }).segment(text)].map((s) => s.index).concat(text.length);
  return dir < 0 ? [...bounds].reverse().find((b) => b < at) ?? 0 : bounds.find((b) => b > at) ?? text.length;
}

/** 按词删除时删到哪：跳过空白，再删到上一个（下一个）空白或标点 */
function wordStep(text: string, at: number, dir: 1 | -1): number {
  const stop = /[\s,.;:!?，。、；：！？]/;
  let i = at;
  if (dir < 0) {
    while (i > 0 && /\s/.test(text[i - 1])) i--;
    while (i > 0 && !stop.test(text[i - 1])) i--;
  } else {
    while (i < text.length && /\s/.test(text[i])) i++;
    while (i < text.length && !stop.test(text[i])) i++;
  }
  return i === at ? graphemeStep(text, at, dir) : i;
}

export function RichTextEditor(props: RichTextEditorProps) {
  const ref = useRef<HTMLDivElement>(null);
  /** 编辑框正在显示的富文本（以它为准；外面传进来的 value 不一样时说明是撤销这类外部修改） */
  const model = useRef(props.value);
  /** 最近一次的选区（焦点去了属性面板时，格式按它改） */
  const selection = useRef<[number, number]>([0, 0]);
  /** 只有光标时设置的格式：接着打的字用它；光标挪走就作废 */
  const pending = useRef<{ at: number; format: RunFormat } | null>(null);
  /** 输入法打字开始时的选区起点 */
  const composeFrom = useRef<number | null>(null);
  const latest = useRef(props);
  latest.current = props;

  const domStyle = (): DomStyle => ({ base: props.base, look: props.look, color: props.color, k: props.k });

  /** 面板上显示的格式：选中文字共同的格式，叠上"接着要打的字"的格式 */
  const editingState = (): RichEditingState => {
    const rt = model.current;
    syncSelection();
    const [a, b] = selection.current;
    const lo = Math.min(a, b), hi = Math.max(a, b);
    const p = rt[locate(rt, lo).p];
    const waiting = lo === hi && pending.current?.at === lo ? pending.current.format : null;
    const format = waiting ?? commonFormat(rt, lo, hi);
    const startFormat = waiting ?? formatAt(rt, lo === hi ? lo : lo + 1);
    return { format, startFormat, paragraph: { list: p.list, level: p.level, align: p.align }, hasRange: lo !== hi };
  };

  /**
   * 用新的富文本重画输入框，选区放到 [anchor, focus]，并通知外面。
   * 打字缺省合并成一步撤销（mergeKey 'text'）；改格式这类单独成一步的传 null。
   */
  const commit = (rt: RichText, anchor: number, focus = anchor, label = '编辑文字', mergeKey: string | null = 'text') => {
    const el = ref.current!;
    model.current = rt;
    renderDom(el, rt, domStyle());
    selection.current = [anchor, focus];
    if (el.ownerDocument.activeElement === el) writeSelection(el, anchor, focus);
    latest.current.onChange(rt, label, mergeKey ?? undefined);
    richEditing.update(editingState());
  };

  /**
   * 编辑框有焦点时，以浏览器当前的选区为准（selectionchange 是异步通知的，按键可能比它先到）；
   * 焦点在属性面板时用最近记下的选区。
   */
  const syncSelection = () => {
    const el = ref.current;
    if (!el || el.ownerDocument.activeElement !== el || composeFrom.current !== null) return;
    const sel = readSelection(el);
    if (sel) selection.current = sel;
  };

  const range = (): [number, number] => {
    syncSelection();
    const [a, b] = selection.current;
    return [Math.min(a, b), Math.max(a, b)];
  };

  /** 在选区处插入文字（替换选中的），格式用"接着要打的字"的格式或者光标前那个字的格式 */
  const insert = (text: string) => {
    const [a, b] = range();
    const format = pending.current?.at === a ? pending.current.format : formatAt(model.current, a);
    pending.current = null;
    commit(replaceRange(model.current, a, b, text, format), a + text.replace(/\r\n?/g, '\n').length);
  };

  // ---------- 遥控器：属性面板、快捷键改格式 ----------

  const controller: RichEditingController = {
    format(patch, label, mergeKey) {
      const [a, b] = range();
      if (a === b) {
        // 没选字：记下来，接着打的字用
        const base = pending.current?.at === a ? pending.current.format : formatAt(model.current, a);
        pending.current = { at: a, format: patchFormat(base, patch) };
        richEditing.update(editingState());
        return;
      }
      const [anchor, focus] = selection.current;
      commit(formatRange(model.current, a, b, patch), anchor, focus, label, mergeKey ? `rich-format:${mergeKey}` : null);
    },
    toggle(flag: FlagKey) {
      const s = editingState();
      const { base, look } = latest.current;
      const on = flag === 'bold'
        ? s.format.bold === 'mixed' || !runIsBold(base, { bold: s.format.bold }, look)
        : s.format[flag] === 'mixed' || !(s.format[flag] ?? (flag === 'strike' ? false : base[flag]));
      const label = { bold: '加粗', italic: '斜体', underline: '下划线', strike: '删除线' }[flag];
      controller.format({ [flag]: on }, label);
    },
    setList(kind: ListKind | null) {
      const [a, b] = range();
      const [anchor, focus] = selection.current;
      commit(formatParagraphs(model.current, a, b, () => ({ list: kind ?? undefined })), anchor, focus, kind ? '项目符号' : '取消项目符号', null);
    },
    indent(dir) {
      const [a, b] = range();
      const [anchor, focus] = selection.current;
      commit(formatParagraphs(model.current, a, b, (p) => ({ level: Math.max(0, Math.min(LIST_MAX_LEVEL, (p.level ?? 0) + dir)) })),
        anchor, focus, dir > 0 ? '增加缩进' : '减少缩进', null);
    },
    align(value) {
      const [a, b] = range();
      const [anchor, focus] = selection.current;
      commit(formatParagraphs(model.current, a, b, () => ({ align: value ?? undefined })), anchor, focus, '段落对齐', null);
    },
    stepSize(dir) {
      const [a, b] = range();
      const { base, look } = latest.current;
      const size = runStyle(base, formatAt(model.current, b > a ? a + 1 : a), look).size;
      controller.format({ size: nextFontSize(size, dir) }, dir > 0 ? '增大字号' : '减小字号', 'step');
    },
    focus() {
      const el = ref.current;
      if (!el) return;
      el.focus({ preventScroll: true });
      writeSelection(el, ...selection.current);
    },
  };
  const controllerRef = useRef(controller);
  controllerRef.current = controller;

  // ---------- 打开、关闭 ----------

  useLayoutEffect(() => {
    const el = ref.current!;
    renderDom(el, model.current, domStyle());
    el.focus({ preventScroll: true });
    const end = textLength(model.current);
    const at = props.caret ? offsetAtPoint(el, ...props.caret) : null;
    selection.current = at !== null ? [at, at] : props.selectAll ? [0, end] : [end, end];
    writeSelection(el, ...selection.current);
    // 遥控器的方法每次渲染都会换新（闭包里是最新的 props），登记一个转发的壳
    const proxy: RichEditingController = {
      format: (...a) => controllerRef.current.format(...a),
      toggle: (...a) => controllerRef.current.toggle(...a),
      setList: (...a) => controllerRef.current.setList(...a),
      indent: (...a) => controllerRef.current.indent(...a),
      align: (...a) => controllerRef.current.align(...a),
      stepSize: (...a) => controllerRef.current.stepSize(...a),
      focus: () => controllerRef.current.focus(),
    };
    return richEditing.register(props.objectId, proxy, editingState());
  }, []);

  // 外部改了内容（撤销、重做、属性面板改了整个元素的格式）：重画，选区尽量留在原处
  useLayoutEffect(() => {
    const el = ref.current!;
    if (sameRich(props.value, model.current) && domMatches(el, props.value)) {
      renderDom(el, model.current, domStyle()); // 样式（字号、颜色、风格）可能变了
    } else {
      model.current = props.value;
      renderDom(el, props.value, domStyle());
      const end = textLength(props.value);
      selection.current = [Math.min(selection.current[0], end), Math.min(selection.current[1], end)];
      pending.current = null;
    }
    if (el.ownerDocument.activeElement === el) writeSelection(el, ...selection.current);
    richEditing.update(editingState());
  }, [props.value, JSON.stringify(props.base), props.look, props.k, props.color]);

  // 选区变化：记下来（焦点去了面板以后还要用），更新面板上显示的格式
  useEffect(() => {
    const el = ref.current!;
    const doc = el.ownerDocument;
    const onSelection = () => {
      if (doc.activeElement !== el || composeFrom.current !== null) return;
      const sel = readSelection(el);
      if (!sel) return;
      selection.current = sel;
      if (pending.current && pending.current.at !== Math.min(...sel)) pending.current = null;
      richEditing.update(editingState());
    };
    // 焦点不在编辑框里时（在属性面板里），点了面板以外的地方就结束编辑
    const onPointerDown = (e: PointerEvent) => {
      const t = e.target as Element | null;
      if (doc.activeElement === el || !t || el.contains(t) || isInTextTools(t)) return;
      latest.current.onFinish();
    };
    doc.addEventListener('selectionchange', onSelection);
    doc.addEventListener('pointerdown', onPointerDown, true);
    return () => {
      doc.removeEventListener('selectionchange', onSelection);
      doc.removeEventListener('pointerdown', onPointerDown, true);
    };
  }, []);

  // ---------- 输入：全部改成对富文本的操作 ----------

  useEffect(() => {
    const el = ref.current!;
    const onBeforeInput = (e: InputEvent) => {
      if (e.isComposing || composeFrom.current !== null) return; // 输入法打字：让浏览器改，打完再读回来
      e.preventDefault();
      const [a, b] = range();
      const rt = model.current;
      switch (e.inputType) {
        case 'insertText':
        case 'insertReplacementText':
          if (e.data) insert(e.data);
          return;
        case 'insertParagraph':
        case 'insertLineBreak': {
          const format = pending.current?.at === a ? pending.current.format : undefined;
          pending.current = null;
          commit(splitParagraph(deleteRange(rt, a, b), a, format), a + 1);
          return;
        }
        case 'deleteContentBackward':
        case 'deleteWordBackward':
        case 'deleteSoftLineBackward':
        case 'deleteHardLineBackward': {
          if (a !== b) return commit(deleteRange(rt, a, b), a);
          const { p, at } = locate(rt, a);
          // 在有项目符号的段首按退格：先去掉项目符号（和常见文字处理软件一致）
          if (at === 0 && rt[p].list) return commit(formatParagraphs(rt, a, a, () => ({ list: undefined })), a, a, '取消项目符号', null);
          if (at === 0 && rt[p].level) return commit(formatParagraphs(rt, a, a, (q) => ({ level: (q.level ?? 1) - 1 })), a, a, '减少缩进', null);
          if (a === 0) return;
          const text = paragraphTextOf(rt, p);
          const start = paragraphStart(rt, p);
          const to = at === 0 ? a - 1
            : e.inputType === 'deleteContentBackward' ? start + graphemeStep(text, at, -1)
            : e.inputType === 'deleteWordBackward' ? start + wordStep(text, at, -1) : start;
          return commit(deleteRange(rt, to, a), to);
        }
        case 'deleteContentForward':
        case 'deleteWordForward':
        case 'deleteSoftLineForward':
        case 'deleteHardLineForward': {
          if (a !== b) return commit(deleteRange(rt, a, b), a);
          if (a >= textLength(rt)) return;
          const { p, at } = locate(rt, a);
          const text = paragraphTextOf(rt, p);
          const start = paragraphStart(rt, p);
          const to = at === text.length ? a + 1
            : e.inputType === 'deleteContentForward' ? start + graphemeStep(text, at, 1)
            : e.inputType === 'deleteWordForward' ? start + wordStep(text, at, 1) : start + text.length;
          return commit(deleteRange(rt, a, to), a);
        }
        case 'deleteByCut':
        case 'deleteByDrag':
          if (a !== b) commit(deleteRange(rt, a, b), a);
          return;
        case 'historyUndo': latest.current.onUndo(); return;
        case 'historyRedo': latest.current.onRedo(); return;
        case 'formatBold': controllerRef.current.toggle('bold'); return;
        case 'formatItalic': controllerRef.current.toggle('italic'); return;
        case 'formatUnderline': controllerRef.current.toggle('underline'); return;
        default: return; // 拖放、浏览器自带的其他格式命令：不接受
      }
    };
    const onCompositionStart = () => {
      const [a, b] = range();
      // 先把选中的字删掉（浏览器也会删，但我们要知道输入法的字从哪里开始）
      if (a !== b) {
        model.current = deleteRange(model.current, a, b);
        renderDom(el, model.current, domStyle());
        writeSelection(el, a);
        selection.current = [a, a];
      }
      composeFrom.current = a;
    };
    const onCompositionEnd = () => {
      const from = composeFrom.current ?? 0;
      composeFrom.current = null;
      const before = model.current;
      const read = readDom(el, before);
      const sel = readSelection(el);
      const to = sel ? Math.max(...sel) : from;
      const format = pending.current?.at === from ? pending.current.format : formatAt(before, from);
      pending.current = null;
      // 输入法打的字统一用正确的格式（浏览器可能把它放在了别的 <span> 里）
      commit(to > from ? formatRange(read, from, to, exactFormat(format)) : read, to);
    };
    el.addEventListener('beforeinput', onBeforeInput);
    el.addEventListener('compositionstart', onCompositionStart);
    el.addEventListener('compositionend', onCompositionEnd);
    return () => {
      el.removeEventListener('beforeinput', onBeforeInput);
      el.removeEventListener('compositionstart', onCompositionStart);
      el.removeEventListener('compositionend', onCompositionEnd);
    };
  }, []);

  const onKeyDown = (e: React.KeyboardEvent) => {
    e.stopPropagation(); // 打字时的按键不触发编辑器的快捷键
    if (composeFrom.current !== null) return;
    const mod = e.ctrlKey || e.metaKey;
    const c = controllerRef.current;
    const handled = (() => {
      if (e.key === 'Escape') { latest.current.onFinish(); return true; }
      if (e.key === 'Tab') {
        const dir = e.shiftKey ? -1 : 1;
        if (!latest.current.onTab?.(dir)) c.indent(dir);
        return true;
      }
      const leave = LEAVE_KEYS[e.key];
      if (leave && !mod && !e.shiftKey && !e.altKey && latest.current.onLeave) {
        const [a, b] = range();
        const atEdge = a === b && (leave === 'up' || leave === 'left' ? a === 0 : a === textLength(model.current));
        return atEdge && latest.current.onLeave(leave);
      }
      if (!mod) return false;
      const key = e.key.toLowerCase();
      if (key === 'z') { (e.shiftKey ? latest.current.onRedo : latest.current.onUndo)(); return true; }
      if (key === 'y') { latest.current.onRedo(); return true; }
      if (key === 'b') { c.toggle('bold'); return true; }
      if (key === 'i') { c.toggle('italic'); return true; }
      if (key === 'u') { c.toggle('underline'); return true; }
      if (key === 'l' || key === 'e' || key === 'r') { c.align(key === 'l' ? 'left' : key === 'e' ? 'center' : 'right'); return true; }
      if (e.shiftKey && (e.key === '>' || e.key === '.' || e.code === 'Period')) { c.stepSize(1); return true; }
      if (e.shiftKey && (e.key === '<' || e.key === ',' || e.code === 'Comma')) { c.stepSize(-1); return true; }
      return false;
    })();
    if (handled) e.preventDefault();
  };

  const onPaste = (e: React.ClipboardEvent) => {
    e.preventDefault();
    const text = e.clipboardData.getData('text/plain');
    if (text && !latest.current.onPasteText?.(text)) insert(text);
  };

  const onBlur = (e: React.FocusEvent) => {
    // 焦点去了属性面板（点了加粗、改字号）：编辑接着进行，格式按记下的选区改
    if (isInTextTools(e.relatedTarget as Element | null)) return;
    latest.current.onFinish();
  };

  const area: CSSProperties = {
    left: props.center[0],
    top: props.center[1],
    width: props.width,
    minHeight: props.height,
    transform: `translate(-50%, -50%) rotate(${props.angle}rad)`,
    justifyContent: props.base.valign === 'top' ? 'flex-start' : props.base.valign === 'bottom' ? 'flex-end' : 'center',
  };
  const editor: CSSProperties = {
    lineHeight: props.base.lineHeight,
    letterSpacing: `${props.base.spacing}em`,
    opacity: props.opacity,
  };

  return (
    <div className="rich-area" style={area}>
      <div
        ref={ref}
        className="rich-editor"
        style={editor}
        contentEditable
        suppressContentEditableWarning
        spellCheck={false}
        role="textbox"
        aria-multiline="true"
        aria-label="编辑文字"
        onKeyDown={onKeyDown}
        onPaste={onPaste}
        onBlur={onBlur}
        onPointerDown={(e) => e.stopPropagation()}
        onDoubleClick={(e) => e.stopPropagation()}
        onContextMenu={(e) => e.stopPropagation()}
        onDrop={(e) => e.preventDefault()}
      />
    </div>
  );
}

/** 哪些方向键可以离开编辑框（光标已经在开头 / 末尾时） */
const LEAVE_KEYS: Record<string, LeaveDirection | undefined> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };

const paragraphTextOf = (rt: RichText, p: number) => rt[p].runs.map((r) => r.text).join('');

/** 把格式写成"整个替换"的修改：没写的字段也明确去掉 */
const exactFormat = (f: RunFormat): Partial<RunFormat> =>
  Object.fromEntries(FORMAT_KEYS.map((k) => [k, f[k]])) as Partial<RunFormat>;
