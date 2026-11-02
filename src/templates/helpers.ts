import type { DiagramItem, DiagramLayout, DiagramObject, SlideProps, TableDesign, TableObject, TextObject } from '../core/model/types';
import type { TemplateSlide } from '../core/templates';
import { TABLE_ROW_HEIGHT, TABLE_TEXT_SIZE, normalizeFractions } from '../core/objects';
import { richFromPlain } from '../core/richtext/rich';

/**
 * 写模板内容用的简写：一页 = 页面类型 + 示例文字，可选版式（variant）、
 * 这一页单独的画面风格（look）和时长。
 */
export const page = (effect: string, props: SlideProps = {}, o: Omit<TemplateSlide, 'effect' | 'props'> = {}): TemplateSlide =>
  ({ effect, props, ...o });

/**
 * 空白页上用自由元素摆出来的一页（标题 + 图示、表格……）。
 * 元素的 id 只要在这一页里不重复就行，新建演示时会换成新的 id。
 */
export const free = (objects: TemplateSlide['objects'], o: Omit<TemplateSlide, 'effect' | 'props' | 'objects'> = {}): TemplateSlide =>
  ({ effect: 'blank', props: {}, objects, ...o });

// ---------- 空白页上的元素 ----------
// 位置、尺寸都是舞台坐标（画面 11.2 × 6.3，原点在中心，y 向上）。

/** 页面标题和下面那行说明的位置：靠左，和效果页面的标题对齐 */
const CONTENT_W = 10;
const HEADING_Y = 2.42;
const HEADING_SIZE = 0.42;
const SUBHEAD_Y = 1.86;
const SUBHEAD_SIZE = 0.2;

/** 页面标题：标题字体、标题色、靠左 */
export const heading = (text: string): TextObject => ({
  id: 'heading', kind: 'text', x: 0, y: HEADING_Y, w: CONTENT_W,
  text: richFromPlain(text), style: { font: 'heading', size: HEADING_SIZE, color: 'heading' },
});

/** 标题下面的一行说明：小一号、次要色 */
export const subhead = (text: string): TextObject => ({
  id: 'subhead', kind: 'text', x: 0, y: SUBHEAD_Y, w: CONTENT_W,
  text: richFromPlain(text), style: { size: SUBHEAD_SIZE, color: 'muted' },
});

interface Box { x?: number; y: number; w: number; h: number }

/** 智能图示 */
export const diagram = (layout: DiagramLayout, items: DiagramItem[], box: Box, o: Pick<DiagramObject, 'colors' | 'textSize'> = {}): DiagramObject => ({
  id: 'diagram', kind: 'diagram', x: box.x ?? 0, y: box.y, w: box.w, h: box.h, layout, items, ...o,
});

/** 一段正文（可以多段，用换行分开）：正文色、靠左、段后留一点空 */
export const body = (text: string, box: Omit<Box, 'h'>, size = 0.24): TextObject => ({
  id: 'body', kind: 'text', x: box.x ?? 0, y: box.y, w: box.w,
  text: richFromPlain(text), style: { size, lineHeight: 1.5, paraSpacing: 0.7 },
});

interface TableOptions {
  design?: TableDesign;
  /** 要突出的那一行（例如"我们"、"本文方法"）：整行加粗、用主题色 */
  highlight?: number;
  /** 各列宽度的比例，缺省平均 */
  cols?: number[];
  /** 字高、行高，缺省和插入的表格一样 */
  size?: number;
  rowHeight?: number;
}

/** 表格：rows 是每行每格的文字，第一行是表头 */
export function table(rows: string[][], box: Omit<Box, 'h'>, o: TableOptions = {}): TableObject {
  const count = Math.max(...rows.map((r) => r.length));
  return {
    id: 'table', kind: 'table', x: box.x ?? 0, y: box.y, w: box.w,
    cols: normalizeFractions(o.cols ?? Array(count).fill(1)),
    rows: rows.map(() => o.rowHeight ?? TABLE_ROW_HEIGHT),
    cells: rows.map((row, r) => Array.from({ length: count }, (_, c) => ({
      text: richFromPlain(row[c] ?? '', r === o.highlight ? { bold: true, color: 'accent' } : {}),
    }))),
    ...(o.design ? { design: o.design } : {}),
    textStyle: { size: o.size ?? TABLE_TEXT_SIZE },
  };
}
