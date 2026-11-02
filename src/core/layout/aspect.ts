import type { AspectId, Presentation } from '../model/types';
import { PX_PER_UNIT, STAGE } from './stage';

/**
 * 画面比例（Presentation.aspect）：放映的屏幕是什么形状。
 *
 * 所有页面、效果、模板都按 16:9 的"设计区"（舞台 11.2 × 6.3）排版。换比例时设计区始终完整地留在画面中间：
 * - 比 16:9 宽（21:9、32:9）：高度不变，左右多出来的地方由背景铺满；
 * - 比 16:9 窄（16:10、4:3）：宽度不变，上下多出来的地方由背景铺满。
 * 所以换比例不会切掉任何内容，也不用重新排版；自由元素可以放进多出来的地方。
 */

export const DEFAULT_ASPECT: AspectId = '16:9';

export interface AspectInfo {
  id: AspectId;
  label: string;
  /** 宽 / 高 */
  ratio: number;
  /** 什么场合用 */
  note: string;
}

export const ASPECTS: readonly AspectInfo[] = [
  { id: '16:9', label: '16:9 宽屏', ratio: 16 / 9, note: '大多数投影、电视和显示器' },
  { id: '16:10', label: '16:10', ratio: 16 / 10, note: '笔记本电脑屏幕全屏放映' },
  { id: '4:3', label: '4:3 标准', ratio: 4 / 3, note: '老式投影仪、部分教室' },
  { id: '21:9', label: '21:9 超宽', ratio: 21 / 9, note: '带鱼屏、影院式大屏' },
  { id: '32:9', label: '32:9 超宽 LED', ratio: 32 / 9, note: '发布会主屏、两块屏拼成的 LED 墙' },
];

/** 设计区的比例（16:9） */
export const DESIGN_ASPECT = STAGE.w / STAGE.h;

export const isAspectId = (v: unknown): v is AspectId => ASPECTS.some((a) => a.id === v);

/** 规范化；16:9 是缺省值，不写进文档 */
export function normalizeAspect(raw: unknown): AspectId | undefined {
  return isAspectId(raw) && raw !== DEFAULT_ASPECT ? raw : undefined;
}

export const aspectInfo = (id: AspectId | undefined): AspectInfo => ASPECTS.find((a) => a.id === (id ?? DEFAULT_ASPECT))!;

/** 这份演示画面的宽高比 */
export const deckAspect = (doc: Pick<Presentation, 'aspect'>): number => aspectInfo(doc.aspect).ratio;

/** 整个画面的大小（舞台单位，原点在中心）：设计区加上多出来的边 */
export function stageFrame(ratio: number): { w: number; h: number } {
  return ratio >= DESIGN_ASPECT ? { w: STAGE.h * ratio, h: STAGE.h } : { w: STAGE.w, h: STAGE.w / ratio };
}

/** 画面的像素尺寸（成片 1080p 的标准下，即一个舞台单位 = PX_PER_UNIT 像素），取偶数方便视频编码 */
export function framePixels(ratio: number, scale = 1): { width: number; height: number } {
  const f = stageFrame(ratio);
  const even = (v: number) => Math.max(2, Math.round((v * PX_PER_UNIT * scale) / 2) * 2);
  return { width: even(f.w), height: even(f.h) };
}

/** 页面的 CSS 比例（缩略图、预览框用），如 "16 / 9" */
export const cssAspect = (id: AspectId | undefined) => aspectInfo(id).id.replace(':', ' / ');
