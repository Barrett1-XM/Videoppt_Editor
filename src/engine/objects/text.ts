import * as THREE from 'three';
import { fontStack, nearestWeight } from '../../core/fonts/catalog';
import type { ResolvedTextStyle } from '../../core/objects/text';
import type { LookStyle } from '../look';
import { TextLine, measureLine, wrapBy, type TextOptions } from '../kit/text';
import { ensureFonts } from '../fonts';

/**
 * 自由元素里的文字：按宽度自动折行（中文规则同效果里的文字），每行一个 TextLine，
 * 所以逐字入场动画（逐字升起、打字机……）对用户自己打的字也有效。
 */

export interface TextBlockResult {
  group: THREE.Group;
  /** 文字区的宽高（宽度就是给定的宽度，高度随行数变） */
  width: number;
  height: number;
  setOpacity(a: number): void;
}

/** 把样式翻译成 TextLine 的参数 */
export function lineOptions(s: ResolvedTextStyle, style: LookStyle): TextOptions {
  const f = style.fontChoice(s.font);
  return {
    size: s.size,
    weight: nearestWeight(f.def, s.weight ?? f.weight),
    family: fontStack(f.def),
    spacing: s.spacing,
    italic: s.italic,
    underline: s.underline,
    sweepGain: 0,
    ...style.textPaint(s.color),
  };
}

/** 画字之前确保字体里这些字已经下载好（文字只在建贴图时画一次） */
export function loadTextFonts(text: string, s: ResolvedTextStyle, style: LookStyle) {
  const f = style.fontChoice(s.font);
  return ensureFonts([{ def: f.def, weight: nearestWeight(f.def, s.weight ?? f.weight) }], text);
}

/**
 * 排一段文字：width 是文本框宽度，原点在文字区中心。空行保留高度（用户敲了回车就是想要空一行）。
 */
export function buildTextBlock(text: string, s: ResolvedTextStyle, width: number, style: LookStyle, opacity = 1): TextBlockResult {
  const o = lineOptions(s, style);
  const measure = (t: string) => measureLine(t, o);
  const rows = text.split('\n').flatMap((p) => (p ? wrapBy(p, width, measure) : ['']));
  const lh = s.size * s.lineHeight;
  const height = Math.max(1, rows.length) * lh;
  const group = new THREE.Group();
  const lines = rows.flatMap((row, i) => {
    if (!row) return [];
    const line = new TextLine(row, o);
    const x = s.align === 'left' ? -width / 2 + line.width / 2 : s.align === 'right' ? width / 2 - line.width / 2 : 0;
    line.group.position.set(x, height / 2 - lh * (i + 0.5), 0);
    group.add(line.group);
    return [line];
  });
  const setOpacity = (a: number) => lines.forEach((l) => l.setOpacity(a));
  setOpacity(opacity);
  return { group, width, height, setOpacity };
}
