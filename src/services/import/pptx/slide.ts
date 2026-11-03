import type { SlideBackground, TransitionSpec } from '../../../core/model/types';
import { BLACK_TRANSITION, TRANSITION_MAX, TRANSITION_MIN } from '../../../core/transitions/catalog';
import { MORPH_TRANSITION } from '../../../core/morph/morph';
import { colorNode, fillColor, readColor } from './colors';
import type { SlideScope } from './context';
import { angleOf } from './geometry';
import { placeholderOf } from './placeholders';
import { imageData } from './shapes';
import { plainOf } from './text';
import { child, find, kids, num, path, type XNode } from './xml';

/**
 * 一页上除了形状以外的东西：背景（页面 → 版式 → 母版，第一个写了的）、转场、演讲备注。
 */

/** 一个部件和它的 XML（背景图片的关系要从写背景的那个部件找） */
export interface Part {
  path: string;
  xml: XNode | undefined;
}

export interface ImportedBackground {
  background: SlideBackground;
  /** 背景的主色（判断画面是深色还是浅色） */
  tone?: string;
}

/** PowerPoint 新建空白演示的背景：白色 */
const WHITE: ImportedBackground = { background: { kind: 'color', color: '#ffffff', decor: false }, tone: '#ffffff' };

export async function readBackground(parts: readonly Part[], scope: SlideScope): Promise<ImportedBackground> {
  for (const part of parts) {
    const bg = path(part.xml, 'p:cSld/p:bg');
    if (!bg) continue;
    const theme = scope.master.theme;
    const ref = child(bg, 'p:bgRef');
    if (ref) {
      // 引用主题的背景样式：大多是纯色或者这个颜色的渐变，按纯色取
      const c = readColor(colorNode(ref), theme);
      if (c) return { background: { kind: 'color', color: c.hex, decor: false }, tone: c.hex };
      continue;
    }
    const fill = child(bg, 'p:bgPr')?.children.find((n) => /^a:(solid|grad|blip|patt|no)Fill$/.test(n.name));
    if (!fill || fill.name === 'a:noFill') return WHITE;
    if (fill.name === 'a:blipFill') {
      const src = await imageData(child(fill, 'a:blip')?.attrs['r:embed'], { ...scope, part: part.path });
      if (src) return { background: { kind: 'image', src, decor: false } };
      continue;
    }
    if (fill.name === 'a:gradFill') {
      const stops = kids(child(fill, 'a:gsLst'), 'a:gs').sort((a, b) => num(a, 'pos', 0)! - num(b, 'pos', 0)!);
      const from = readColor(colorNode(stops[0]), theme);
      const to = readColor(colorNode(stops[stops.length - 1]), theme);
      if (from && to) {
        // PowerPoint 的角度：0° 从左到右、90° 从上到下；我们的：0° 从上到下、90° 从左到右
        const angle = (((90 - angleOf(num(child(fill, 'a:lin'), 'ang', 5400000))) % 360) + 360) % 360;
        return { background: { kind: 'gradient', from: from.hex, to: to.hex, angle, decor: false }, tone: mix(from.hex, to.hex) };
      }
      continue;
    }
    const c = fillColor(fill, theme);
    if (c) return { background: { kind: 'color', color: c.hex, decor: false }, tone: c.hex };
  }
  return WHITE;
}

function mix(a: string, b: string): string {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const ch = (shift: number) => Math.round((((pa >> shift) & 255) + ((pb >> shift) & 255)) / 2);
  return '#' + [16, 8, 0].map((s) => ch(s).toString(16).padStart(2, '0')).join('');
}

/** 转场速度（spd）的大约时长 */
const SPEED: Record<string, number> = { fast: 0.5, med: 0.75, slow: 1 };

/**
 * 转场：平滑 → 平滑，"经过黑色淡出" → 黑场，其他都用叠化（时长照搬）。
 * 没有转场的页在 PowerPoint 里是直接切换，用最短的叠化。
 */
export function readTransition(slide: XNode | undefined): TransitionSpec {
  // 新转场写在兼容标记的 Choice 里（旧版本读 Fallback），所以先看 Choice
  const alt = kids(slide, 'mc:AlternateContent').find((a) => find(a, 'p:transition'));
  const tr = child(child(alt, 'mc:Choice'), 'p:transition') ?? child(slide, 'p:transition') ?? find(alt, 'p:transition');
  if (!tr || !tr.children.length) return { preset: 'crossfade', duration: TRANSITION_MIN };
  const ms = num(tr, 'p14:dur');
  const duration = Math.round(Math.max(TRANSITION_MIN, Math.min(TRANSITION_MAX, ms !== undefined ? ms / 1000 : SPEED[tr.attrs.spd ?? 'fast'] ?? 0.5)) * 100) / 100;
  if (find(tr, 'p159:morph')) return { preset: MORPH_TRANSITION, duration };
  if (child(tr, 'p:fade')?.attrs.thruBlk === '1' || child(tr, 'p:fade')?.attrs.thruBlk === 'true') return { preset: BLACK_TRANSITION, duration };
  return { preset: 'crossfade', duration };
}

/** 演讲备注：备注页上正文占位符的文字 */
export function readNotes(scope: SlideScope, slidePath: string): string | undefined {
  const notesPath = scope.pkg.relOfType(slidePath, 'notesSlide');
  const tree = path(notesPath ? scope.pkg.xml(notesPath) : undefined, 'p:cSld/p:spTree');
  const body = tree?.children.find((n) => n.name === 'p:sp' && placeholderOf(n)?.type === 'body');
  const text = plainOf(child(body, 'p:txBody'));
  return text || undefined;
}
