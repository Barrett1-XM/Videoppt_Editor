import type { EditorStore } from '../../core/store/EditorStore';
import type { ListKind, RichText, RunFormat, ShapeObject, Slide, TableObject, TextObject, TextStyle } from '../../core/model/types';
import { updateObjects, type ObjectPatch } from '../../core/commands';
import { findSlide } from '../../core/model/queries';
import { resolveLook, slideTheme, type LookDef } from '../../core/looks';
import { pxToUnits, unitsToPx } from '../../core/layout';
import {
  BOLD_WEIGHT, REGULAR_WEIGHT, TEXT_SIZE_MAX, TEXT_SIZE_MIN, cellRange, cellTextStyle, cellsIn, clampRange, isBoldWeight, mapCells,
  resolveTextStyle, runIsBold, runStyle, sameRange, selectedObjects, wholeTable, type CellRange, type ResolvedTextStyle, type RunStyle,
  type TextAlign,
} from '../../core/objects';
import { LIST_LEVELS, allFormats, formatAll, formatAt, mapFormats, mapParagraphs, type FlagKey } from '../../core/richtext';
import { richEditing } from '../state/richEditing';
import { tableSelection } from '../state/tableSelection';

/**
 * 文字格式的操作：加粗、斜体、下划线、删除线、颜色、字号、字体、对齐、项目符号、缩进。
 * 属性面板和快捷键（Ctrl+B、Ctrl+Shift+> ……）共用。
 *
 * 三种情况，规则只写在这里：
 * - 选中了元素（没在打字）：改整个元素。元素的文字样式改了，里面每截文字自己的同类格式就去掉，
 *   保证"选中文本框点加粗"之后整个都是粗的（和 PowerPoint 一样）。文本框改 style，形状、表格改 textStyle。
 * - 表格里选中了几格（见 state/tableSelection.ts）：只改这几格，样式写成这几格文字自己的格式；
 *   行距、字距、上下对齐这类没法按格子分开的，仍然改整个表格。
 * - 正在画面上打字：只改选中的字（或者光标处接着要打的字），交给编辑框（见 state/richEditing.ts）。
 */

/** 可以改文字格式的元素 */
export type TextHolder = TextObject | ShapeObject | TableObject;

export const holdsText = (o: { kind: string }): o is TextHolder => o.kind === 'text' || o.kind === 'shape' || o.kind === 'table';

/** 有文字可改的元素：文本框、表格，和已经写了字的形状（空形状不显示文字格式，也不响应 Ctrl+B 这类快捷键） */
export const showsText = (o: TextHolder) => o.kind !== 'shape' || !!o.text;

/** 元素的文字样式（所有字段都有值）；表格是所有格子共同的样式 */
export const textStyleOf = (o: TextHolder): ResolvedTextStyle =>
  resolveTextStyle(o.kind === 'text' ? o.style : o.textStyle, o.kind === 'text' ? 'box' : o.kind === 'shape' ? 'shape' : 'cell');

/** 表格里选中的那几格；没选、或者选的就是整个表格时返回 null（按整个元素改） */
export function cellPart(o: TextHolder): CellRange | null {
  if (o.kind !== 'table') return null;
  const sel = tableSelection.get();
  if (!sel || sel.id !== o.id) return null;
  const range = clampRange(o, cellRange(sel.anchor, sel.focus));
  return sameRange(range, wholeTable(o)) ? null : range;
}

/** 要改的每一段富文本和它的基础样式：文本框、形状是它自己的字；表格是选中的格子（没选时所有格子） */
function textsOf(o: TextHolder): { rt: RichText; base: ResolvedTextStyle }[] {
  if (o.kind !== 'table') return [{ rt: o.text ?? [{ runs: [] }], base: textStyleOf(o) }];
  return cellsIn(cellPart(o) ?? wholeTable(o)).map(([r, c]) => ({ rt: o.cells[r][c].text, base: cellTextStyle(o, r, c) }));
}

/** 把 fn 用到要改的每一段富文本上，得到元素的修改（空形状没有字，不改） */
function mapTexts(o: TextHolder, fn: (rt: RichText) => RichText): ObjectPatch {
  if (o.kind === 'table') return { cells: mapCells(o, cellPart(o) ?? wholeTable(o), (cell) => ({ ...cell, text: fn(cell.text) })).cells };
  return o.text ? { text: fn(o.text) } : {};
}

/** 字号档位（像素，按 1080p 成片计），和 PowerPoint 的字号下拉框一样一档一档跳 */
export const FONT_SIZE_STEPS_PX = [12, 14, 16, 18, 20, 24, 28, 32, 36, 40, 44, 48, 56, 64, 72, 80, 96, 112, 128, 144, 160, 200, 240, 300, 360, 480, 600] as const;

export function nextFontSize(size: number, dir: 1 | -1): number {
  const px = unitsToPx(size);
  const steps = FONT_SIZE_STEPS_PX;
  const next = dir > 0 ? steps.find((s) => s > px + 0.5) ?? steps[steps.length - 1] : [...steps].reverse().find((s) => s < px - 0.5) ?? steps[0];
  return Math.min(TEXT_SIZE_MAX, Math.max(TEXT_SIZE_MIN, pxToUnits(next)));
}

const context = (store: EditorStore) => {
  const s = store.getState();
  const slide = findSlide(s.doc, s.selectedId) ?? s.doc.slides[0];
  return { slide, look: resolveLook(slideTheme(s.doc.theme, slide)), targets: textTargets(slide, s.selection) };
};

/** 选中的元素里能改文字格式的那些 */
export function textTargets(slide: Slide, selection: readonly string[]): TextHolder[] {
  return selectedObjects(slide, selection).filter(holdsText);
}

/** 正在打字的编辑框（只在它编辑的正是选中的元素时才算） */
function activeEditor(targets: readonly TextHolder[]) {
  const session = richEditing.get();
  return session && targets.some((o) => o.id === session.objectId) ? session.controller : null;
}

/** 元素的文字样式改了哪些字段，里面每截文字的哪些格式就要去掉 */
const OVERRIDDEN_BY: Partial<Record<keyof TextStyle, keyof RunFormat>> = {
  font: 'font', size: 'size', weight: 'bold', italic: 'italic', underline: 'underline', color: 'color',
};

/** 只能整个元素一起改的样式（表格里选了几格时也改整个表格） */
const WHOLE_ONLY: readonly (keyof TextStyle)[] = ['valign', 'lineHeight', 'spacing', 'paraSpacing'];

/** 文字样式写成一截文字自己的格式（表格里选了几格时用） */
function asRunFormat(style: Partial<TextStyle>): Partial<RunFormat> {
  const f: Partial<RunFormat> = {};
  if ('font' in style) f.font = style.font;
  if ('size' in style) f.size = style.size;
  if ('weight' in style) f.bold = style.weight === undefined ? undefined : isBoldWeight(style.weight);
  if ('italic' in style) f.italic = style.italic;
  if ('underline' in style) f.underline = style.underline;
  if ('color' in style) f.color = style.color;
  return f;
}

/** 改元素的文字样式（同时去掉文字里被它盖住的格式，align 同时去掉段落自己的对齐） */
function stylePatch(o: TextHolder, style: Partial<TextStyle>): ObjectPatch {
  const part = cellPart(o);
  if (part) {
    // 表格里选了几格：能按格子分开的写进这几格的文字，其余的改整个表格
    const whole = Object.fromEntries(Object.entries(style).filter(([k]) => WHOLE_ONLY.includes(k as keyof TextStyle)));
    const runs = asRunFormat(style);
    const patch = mapTexts(o, (rt) => {
      let next = Object.keys(runs).length ? formatAll(rt, runs) : rt;
      if ('align' in style) next = mapParagraphs(next, () => ({ align: style.align }));
      return next;
    });
    return Object.keys(whole).length ? { ...patch, textStyle: whole } : patch;
  }
  const strip: Partial<RunFormat> = {};
  for (const k of Object.keys(style) as (keyof TextStyle)[]) {
    const run = OVERRIDDEN_BY[k];
    if (run) strip[run] = undefined;
  }
  const patch = mapTexts(o, (rt) => {
    let next = Object.keys(strip).length ? formatAll(rt, strip) : rt;
    if ('align' in style) next = mapParagraphs(next, () => ({ align: undefined }));
    return next;
  });
  return { ...patch, ...(o.kind === 'text' ? { style } : { textStyle: style }) };
}

/** 给选中的元素改文字样式；连续拖动（字号滑块、颜色）时传 mergeKey，合并成一步撤销 */
export function applyTextStyle(store: EditorStore, patch: Partial<TextStyle> | ((o: TextHolder) => Partial<TextStyle>), label = '文字格式', mergeKey?: string) {
  const { slide, targets } = context(store);
  if (!targets.length) return;
  const patches = Object.fromEntries(targets.map((o) => [o.id, stylePatch(o, typeof patch === 'function' ? patch(o) : patch)]));
  store.dispatch(updateObjects(slide.id, patches, label, mergeKey && `text-style:${mergeKey}`));
}

/** 改选中元素里的富文本（每个元素按自己的内容算） */
function applyRich(store: EditorStore, fn: (rt: RichText) => RichText, label: string) {
  const { slide, targets } = context(store);
  const patches = Object.fromEntries(targets.map((o) => [o.id, mapTexts(o, fn)]).filter(([, p]) => Object.keys(p).length));
  if (Object.keys(patches).length) store.dispatch(updateObjects(slide.id, patches, label));
}

/** 这个元素里（表格里选了几格时是这几格）的字是不是全都有这个格式（加粗按实际字重判断：标题字体本身可能就是粗的） */
export function hasFlag(o: TextHolder, flag: FlagKey, look: LookDef): boolean {
  return textsOf(o).every(({ rt, base }) => {
    const formats = allFormats(rt);
    const list = formats.length ? formats : [{}];
    if (flag === 'bold') return list.every((f) => runIsBold(base, f, look));
    if (flag === 'strike') return list.every((f) => !!f.strike);
    return list.every((f) => f[flag] ?? base[flag]);
  });
}

/**
 * 面板上显示的字体、字号、颜色：通常是元素的文字样式；表格里选了几格时是第一格开头的文字的样式。
 */
export function displayStyleOf(o: TextHolder, look: LookDef): RunStyle {
  const first = textsOf(o)[0];
  if (!cellPart(o) || !first) return runStyle(textStyleOf(o), {}, look);
  return runStyle(first.base, formatAt(first.rt, 0), look);
}

const FLAG_LABELS: Record<FlagKey, string> = { bold: '加粗', italic: '斜体', underline: '下划线', strike: '删除线' };

/** 加粗 / 斜体 / 下划线 / 删除线：全部都有就全部去掉，否则全部加上 */
export function toggleTextFlag(store: EditorStore, flag: FlagKey) {
  const { targets, look } = context(store);
  if (!targets.length) return;
  const editor = activeEditor(targets);
  if (editor) return editor.toggle(flag);
  const on = !targets.every((o) => hasFlag(o, flag, look));
  const label = FLAG_LABELS[flag];
  if (flag === 'bold') applyTextStyle(store, { weight: on ? BOLD_WEIGHT : REGULAR_WEIGHT }, label);
  else if (flag === 'strike') applyRich(store, (rt) => formatAll(rt, { strike: on || undefined }), label);
  else applyTextStyle(store, { [flag]: on }, label);
}

/** 文字颜色、字体、字号（像素值已换算成舞台单位）。打字时改选中的字 */
export function setTextFormat(store: EditorStore, patch: Pick<RunFormat, 'color' | 'font' | 'size'>, label: string, mergeKey?: string) {
  const { targets } = context(store);
  const editor = activeEditor(targets);
  if (editor) return editor.format(patch, label, mergeKey);
  applyTextStyle(store, patch, label, mergeKey);
}

export function setTextAlign(store: EditorStore, align: TextAlign) {
  const { targets } = context(store);
  const editor = activeEditor(targets);
  if (editor) return editor.align(align);
  applyTextStyle(store, { align }, '文字对齐');
}

/** 字号放大 / 缩小一档：每个元素从自己的字号起跳，里面单独设了字号的字按同样的比例变 */
export function stepFontSize(store: EditorStore, dir: 1 | -1) {
  const { slide, targets } = context(store);
  if (!targets.length) return;
  const editor = activeEditor(targets);
  if (editor) return editor.stepSize(dir);
  const clampSize = (v: number) => Math.min(TEXT_SIZE_MAX, Math.max(TEXT_SIZE_MIN, v));
  const patches = Object.fromEntries(targets.map((o) => {
    if (cellPart(o)) {
      // 表格里选了几格：每截文字从自己的字号起跳
      const base = textStyleOf(o).size;
      return [o.id, mapTexts(o, (rt) => mapFormats(rt, (f) => ({ ...f, size: nextFontSize(f.size ?? base, dir) })))];
    }
    const size = textStyleOf(o).size;
    const next = nextFontSize(size, dir);
    const k = next / size;
    const patch: ObjectPatch = {
      ...mapTexts(o, (rt) => mapFormats(rt, (f) => (f.size ? { ...f, size: clampSize(f.size * k) } : f))),
      ...(o.kind === 'text' ? { style: { size: next } } : { textStyle: { size: next } }),
    };
    return [o.id, patch];
  }));
  store.dispatch(updateObjects(slide.id, patches, dir > 0 ? '增大字号' : '减小字号', 'text-style:step'));
}

/** 项目符号：没打字时整个元素的每一段；kind 为 null 时去掉 */
export function setListKind(store: EditorStore, kind: ListKind | null) {
  const { targets } = context(store);
  const editor = activeEditor(targets);
  if (editor) return editor.setList(kind);
  applyRich(store, (rt) => mapParagraphs(rt, () => ({ list: kind ?? undefined })), kind ? '项目符号' : '取消项目符号');
}

/** 缩进一级 / 减少一级 */
export function indentText(store: EditorStore, dir: 1 | -1) {
  const { targets } = context(store);
  const editor = activeEditor(targets);
  if (editor) return editor.indent(dir);
  applyRich(store, (rt) => mapParagraphs(rt, (p) => ({ level: Math.max(0, Math.min(LIST_LEVELS - 1, (p.level ?? 0) + dir)) })), dir > 0 ? '增加缩进' : '减少缩进');
}

/** 面板上显示的对齐：所有段落（表格里选了几格时是这几格的）都一样时是它，否则是元素的对齐 */
export function alignOf(o: TextHolder): TextAlign {
  const base = textStyleOf(o).align;
  const aligns = textsOf(o).flatMap(({ rt }) => rt.map((p) => p.align ?? base));
  return aligns.every((a) => a === aligns[0]) ? aligns[0] ?? base : base;
}

/** 元素里所有段落的项目符号都一样时返回它（null = 都没有），否则 'mixed' */
export function listKindOf(o: TextHolder): ListKind | null | 'mixed' {
  const kinds = textsOf(o).flatMap(({ rt }) => rt.map((p) => p.list ?? null));
  return kinds.every((k) => k === kinds[0]) ? kinds[0] ?? null : 'mixed';
}
