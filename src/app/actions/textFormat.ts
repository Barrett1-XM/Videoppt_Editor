import type { EditorStore } from '../../core/store/EditorStore';
import type { ShapeObject, Slide, TextObject, TextStyle } from '../../core/model/types';
import { updateObjects, type ObjectPatch } from '../../core/commands';
import { findSlide } from '../../core/model/queries';
import { resolveLook, slideTheme, type LookDef } from '../../core/looks';
import { pxToUnits, unitsToPx } from '../../core/layout';
import {
  BOLD_WEIGHT, TEXT_SIZE_MAX, TEXT_SIZE_MIN, effectiveWeight, isBoldWeight, resolveTextStyle, selectedObjects,
  type ResolvedTextStyle, type TextAlign,
} from '../../core/objects';

/**
 * 文字格式的操作：加粗、斜体、下划线、对齐、字号。属性面板和快捷键（Ctrl+B、Ctrl+Shift+> ……）共用。
 * 选中的文本框和带字的形状一起改；文本框改 style，形状改 textStyle。
 */

/** 可以改文字格式的元素 */
export type TextHolder = TextObject | ShapeObject;

export const holdsText = (o: { kind: string }): o is TextHolder => o.kind === 'text' || o.kind === 'shape';

/** 有文字可改的元素：文本框，和已经写了字的形状（空形状不显示文字格式，也不响应 Ctrl+B 这类快捷键） */
export const showsText = (o: TextHolder) => o.kind === 'text' || !!o.text;

/** 元素的文字样式（所有字段都有值） */
export const textStyleOf = (o: TextHolder): ResolvedTextStyle =>
  o.kind === 'text' ? resolveTextStyle(o.style, 'box') : resolveTextStyle(o.textStyle, 'shape');

/** 字号档位（像素，按 1080p 成片计），和 PowerPoint 的字号下拉框一样一档一档跳 */
export const FONT_SIZE_STEPS_PX = [12, 14, 16, 18, 20, 24, 28, 32, 36, 40, 44, 48, 56, 64, 72, 80, 96, 112, 128, 144, 160, 200, 240, 300, 360, 480, 600] as const;

const context = (store: EditorStore) => {
  const s = store.getState();
  const slide = findSlide(s.doc, s.selectedId) ?? s.doc.slides[0];
  return { slide, look: resolveLook(slideTheme(s.doc.theme, slide)), targets: textTargets(slide, s.selection) };
};

/** 选中的元素里能改文字格式的那些 */
export function textTargets(slide: Slide, selection: readonly string[]): TextHolder[] {
  return selectedObjects(slide, selection).filter(holdsText);
}

const stylePatch = (o: TextHolder, style: Partial<TextStyle>): ObjectPatch => (o.kind === 'text' ? { style } : { textStyle: style });

/** 给选中的文字改格式；连续拖动（字号滑块、颜色）时传 mergeKey，合并成一步撤销 */
export function applyTextStyle(store: EditorStore, patch: Partial<TextStyle> | ((o: TextHolder) => Partial<TextStyle>), label = '文字格式', mergeKey?: string) {
  const { slide, targets } = context(store);
  if (!targets.length) return;
  const patches = Object.fromEntries(targets.map((o) => [o.id, stylePatch(o, typeof patch === 'function' ? patch(o) : patch)]));
  store.dispatch(updateObjects(slide.id, patches, label, mergeKey && `text-style:${mergeKey}`));
}

/** 是否加粗（字重跟随风格时按风格的字重判断） */
export const isBold = (o: TextHolder, look: LookDef) => isBoldWeight(effectiveWeight(textStyleOf(o), look));

export type TextFlag = 'bold' | 'italic' | 'underline';

export function hasFlag(o: TextHolder, flag: TextFlag, look: LookDef): boolean {
  if (flag === 'bold') return isBold(o, look);
  return textStyleOf(o)[flag];
}

/** 加粗 / 斜体 / 下划线：全部都有就全部去掉，否则全部加上 */
export function toggleTextFlag(store: EditorStore, flag: TextFlag) {
  const { targets, look } = context(store);
  if (!targets.length) return;
  const on = !targets.every((o) => hasFlag(o, flag, look));
  const label = { bold: '加粗', italic: '斜体', underline: '下划线' }[flag];
  if (flag === 'bold') applyTextStyle(store, { weight: on ? BOLD_WEIGHT : 400 }, label);
  else applyTextStyle(store, { [flag]: on }, label);
}

export function setTextAlign(store: EditorStore, align: TextAlign) {
  applyTextStyle(store, { align }, '文字对齐');
}

/** 字号放大 / 缩小一档（每个元素从自己的字号起跳） */
export function stepFontSize(store: EditorStore, dir: 1 | -1) {
  applyTextStyle(store, (o) => ({ size: nextFontSize(textStyleOf(o).size, dir) }), dir > 0 ? '增大字号' : '减小字号', 'step');
}

export function nextFontSize(size: number, dir: 1 | -1): number {
  const px = unitsToPx(size);
  const steps = FONT_SIZE_STEPS_PX;
  const next = dir > 0 ? steps.find((s) => s > px + 0.5) ?? steps[steps.length - 1] : [...steps].reverse().find((s) => s < px - 0.5) ?? steps[0];
  return Math.min(TEXT_SIZE_MAX, Math.max(TEXT_SIZE_MIN, pxToUnits(next)));
}
