import type { EditorStore } from '../../core/store/EditorStore';
import type { ListKind, RichText, RunFormat, ShapeObject, Slide, TextObject, TextStyle } from '../../core/model/types';
import { updateObjects, type ObjectPatch } from '../../core/commands';
import { findSlide } from '../../core/model/queries';
import { resolveLook, slideTheme, type LookDef } from '../../core/looks';
import { pxToUnits, unitsToPx } from '../../core/layout';
import {
  BOLD_WEIGHT, REGULAR_WEIGHT, TEXT_SIZE_MAX, TEXT_SIZE_MIN, resolveTextStyle, runIsBold, selectedObjects,
  type ResolvedTextStyle, type TextAlign,
} from '../../core/objects';
import { LIST_LEVELS, allFormats, formatAll, mapFormats, mapParagraphs, type FlagKey } from '../../core/richtext';
import { richEditing } from '../state/richEditing';

/**
 * 文字格式的操作：加粗、斜体、下划线、删除线、颜色、字号、字体、对齐、项目符号、缩进。
 * 属性面板和快捷键（Ctrl+B、Ctrl+Shift+> ……）共用。
 *
 * 两种情况，规则只写在这里：
 * - 选中了元素（没在打字）：改整个元素。元素的文字样式改了，里面每截文字自己的同类格式就去掉，
 *   保证"选中文本框点加粗"之后整个都是粗的（和 PowerPoint 一样）。文本框改 style，形状改 textStyle。
 * - 正在画面上打字：只改选中的字（或者光标处接着要打的字），交给编辑框（见 state/richEditing.ts）。
 */

/** 可以改文字格式的元素 */
export type TextHolder = TextObject | ShapeObject;

export const holdsText = (o: { kind: string }): o is TextHolder => o.kind === 'text' || o.kind === 'shape';

/** 有文字可改的元素：文本框，和已经写了字的形状（空形状不显示文字格式，也不响应 Ctrl+B 这类快捷键） */
export const showsText = (o: TextHolder) => o.kind === 'text' || !!o.text;

/** 元素的文字样式（所有字段都有值） */
export const textStyleOf = (o: TextHolder): ResolvedTextStyle =>
  o.kind === 'text' ? resolveTextStyle(o.style, 'box') : resolveTextStyle(o.textStyle, 'shape');

const richOf = (o: TextHolder): RichText => o.text ?? [{ runs: [] }];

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

/** 改元素的文字样式（同时去掉文字里被它盖住的格式，align 同时去掉段落自己的对齐） */
function stylePatch(o: TextHolder, style: Partial<TextStyle>): ObjectPatch {
  const strip: Partial<RunFormat> = {};
  for (const k of Object.keys(style) as (keyof TextStyle)[]) {
    const run = OVERRIDDEN_BY[k];
    if (run) strip[run] = undefined;
  }
  let text = richOf(o);
  if (Object.keys(strip).length) text = formatAll(text, strip);
  if ('align' in style) text = mapParagraphs(text, () => ({ align: undefined }));
  const patch: ObjectPatch = o.kind === 'text' ? { style } : { textStyle: style };
  if (o.text) patch.text = text;
  return patch;
}

/** 给选中的元素改文字样式；连续拖动（字号滑块、颜色）时传 mergeKey，合并成一步撤销 */
export function applyTextStyle(store: EditorStore, patch: Partial<TextStyle> | ((o: TextHolder) => Partial<TextStyle>), label = '文字格式', mergeKey?: string) {
  const { slide, targets } = context(store);
  if (!targets.length) return;
  const patches = Object.fromEntries(targets.map((o) => [o.id, stylePatch(o, typeof patch === 'function' ? patch(o) : patch)]));
  store.dispatch(updateObjects(slide.id, patches, label, mergeKey && `text-style:${mergeKey}`));
}

/** 改选中元素里的富文本（每个元素按自己的内容算） */
function applyRich(store: EditorStore, fn: (rt: RichText, o: TextHolder) => RichText, label: string) {
  const { slide, targets } = context(store);
  const patches = Object.fromEntries(targets.filter((o) => o.text).map((o) => [o.id, { text: fn(richOf(o), o) } as ObjectPatch]));
  if (Object.keys(patches).length) store.dispatch(updateObjects(slide.id, patches, label));
}

/** 这个元素里的字是不是全都有这个格式（加粗按实际字重判断：标题字体本身可能就是粗的） */
export function hasFlag(o: TextHolder, flag: FlagKey, look: LookDef): boolean {
  const base = textStyleOf(o);
  const formats = allFormats(richOf(o));
  const list = formats.length ? formats : [{}];
  if (flag === 'bold') return list.every((f) => runIsBold(base, f, look));
  if (flag === 'strike') return list.every((f) => !!f.strike);
  return list.every((f) => f[flag] ?? base[flag]);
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
  const patches = Object.fromEntries(targets.map((o) => {
    const size = textStyleOf(o).size;
    const next = nextFontSize(size, dir);
    const k = next / size;
    const patch: ObjectPatch = o.kind === 'text' ? { style: { size: next } } : { textStyle: { size: next } };
    if (o.text) patch.text = mapFormats(o.text, (f) => (f.size ? { ...f, size: Math.min(TEXT_SIZE_MAX, Math.max(TEXT_SIZE_MIN, f.size * k)) } : f));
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

/** 元素里所有段落的项目符号都一样时返回它（null = 都没有），否则 'mixed' */
export function listKindOf(o: TextHolder): ListKind | null | 'mixed' {
  const kinds = richOf(o).map((p) => p.list ?? null);
  return kinds.every((k) => k === kinds[0]) ? kinds[0] : 'mixed';
}
