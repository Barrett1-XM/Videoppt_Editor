import type { Presentation } from '../../core/model/types';
import { withoutHidden } from '../../core/model/queries';
import { deckAspect, framePixels, stageFrame } from '../../core/layout/aspect';
import { STAGE } from '../../core/layout/stage';
import { wrapText } from '../../engine/kit/text';
import { buildPdf, type PdfPage } from './pdf';
import { canvasJpeg, renderStills } from './stills';

/**
 * 导出 PDF：
 * - slides：一页一张幻灯片（按演示的画面比例），适合发给评委、打印、在没有本软件的电脑上翻看；
 * - notes：备注页（A4 竖版），上面是幻灯片、下面是演讲备注，适合排练和打印讲稿。
 *
 * 画面是在浏览器里渲染好的图片，所以和放映时停住的画面完全一样（字体、光效、图示都在）；
 * 代价是 PDF 里的字不能选中、搜索。
 */
export type PdfLayout = 'slides' | 'notes';

export interface PdfOptions {
  layout: PdfLayout;
  /** 隐藏的页也导出。缺省不导出（和放映一样） */
  hidden?: boolean;
  /** 画面的清晰度：16:9 时的像素宽度（缺省 1920），其他画面比例按同样的清晰度换算 */
  width?: number;
  signal?: AbortSignal;
  onProgress?: (done: number, total: number) => void;
}

const CREATOR = '发布会级演示编辑器';

/** 每个舞台单位多少点：16:9 的页面是 960 × 540 点（13.333 × 7.5 英寸），和 PowerPoint 的宽屏一样 */
const PT_PER_UNIT = 960 / STAGE.w;
/** A4 竖版（点） */
const A4 = { w: 595.28, h: 841.89 };
/** 备注页的边距（点） */
const MARGIN = 42;
/** 备注页画成图片时每点多少像素（约 200 dpi，打印清楚） */
const NOTE_SCALE = 200 / 72;

export async function exportPdf(deck: Presentation, o: PdfOptions): Promise<Blob> {
  const doc = o.hidden ? deck : withoutHidden(deck);
  if (!doc.slides.length) throw new Error('演示里还没有页面');
  const ratio = deckAspect(doc);
  const { width, height } = framePixels(ratio, (o.width ?? 1920) / 1920);
  const frame = stageFrame(ratio);
  const page = { w: frame.w * PT_PER_UNIT, h: frame.h * PT_PER_UNIT };
  // 渲染画面占进度的大头；备注页排版很快
  const stills = await renderStills(doc, {
    width, height, signal: o.signal,
    onProgress: (d, t) => o.onProgress?.(d, t + (o.layout === 'notes' ? 1 : 0)),
  });

  let pages: PdfPage[];
  if (o.layout === 'slides') {
    pages = stills.map((s) => ({
      width: page.w, height: page.h,
      images: [{ jpeg: s.jpeg, pxW: width, pxH: height, x: 0, y: 0, w: page.w, h: page.h }],
    }));
  } else {
    pages = [];
    for (const [i, s] of stills.entries()) {
      if (o.signal?.aborted) throw new DOMException('已取消', 'AbortError');
      pages.push(...(await notesPages(s.jpeg, width, height, i + 1, doc.slides.length, s.slide.notes ?? '')));
    }
  }
  o.onProgress?.(1, 1);
  const bytes = buildPdf(pages, { title: doc.title, creator: CREATOR });
  return new Blob([bytes], { type: 'application/pdf' });
}

// ---------- 备注页 ----------

const NOTE_FONT = '"PingFang SC","Microsoft YaHei","Noto Sans SC","Source Han Sans SC",system-ui,sans-serif';
const NOTE_SIZE = 11.5;
const NOTE_LINE = 1.65;

/**
 * 一页幻灯片的备注页：上面是幻灯片（带细边框），下面是"第 n 页"和备注。
 * 备注太长放不下时接着排到下一页（只有文字，标"续"）。
 */
async function notesPages(jpeg: Uint8Array, pxW: number, pxH: number, n: number, count: number, notes: string): Promise<PdfPage[]> {
  const slideW = A4.w - MARGIN * 2;
  const slideH = (slideW * pxH) / pxW;
  const textTop = MARGIN + slideH + 30;

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(A4.w * NOTE_SCALE);
  canvas.height = Math.round(A4.h * NOTE_SCALE);
  const g = canvas.getContext('2d')!;
  g.scale(NOTE_SCALE, NOTE_SCALE);
  g.font = `${NOTE_SIZE}px ${NOTE_FONT}`;
  const paragraphs = notes.trim() ? notes.trim().split('\n') : [];
  const lines = paragraphs.flatMap((p) => (p.trim() ? wrapText(g, p, slideW) : ['']));

  const lineH = NOTE_SIZE * NOTE_LINE;
  const pages: PdfPage[] = [];
  let at = 0;
  let first = true;
  do {
    const top = first ? textTop : MARGIN + 26;
    const room = Math.max(1, Math.floor((A4.h - MARGIN - top) / lineH));
    const chunk = lines.slice(at, at + room);
    at += chunk.length;

    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, canvas.width, canvas.height);
    g.restore();
    g.fillStyle = '#6b7280';
    g.font = `600 ${9.5}px ${NOTE_FONT}`;
    g.textBaseline = 'alphabetic';
    const label = first ? `第 ${n} 页 / 共 ${count} 页` : `第 ${n} 页备注（续）`;
    g.fillText(label, MARGIN, first ? textTop - 12 : MARGIN + 8);
    g.fillStyle = '#111827';
    g.font = `${NOTE_SIZE}px ${NOTE_FONT}`;
    chunk.forEach((line, k) => g.fillText(line, MARGIN, top + lineH * k + NOTE_SIZE));
    if (first && !lines.length) {
      g.fillStyle = '#9ca3af';
      g.fillText('（这一页没有备注）', MARGIN, top + NOTE_SIZE);
    }
    if (first) {
      g.strokeStyle = '#d1d5db';
      g.lineWidth = 0.75;
      g.strokeRect(MARGIN - 0.5, MARGIN - 0.5, slideW + 1, slideH + 1);
    }

    const images = [{ jpeg: await canvasJpeg(canvas, 0.9), pxW: canvas.width, pxH: canvas.height, x: 0, y: 0, w: A4.w, h: A4.h }];
    // 幻灯片单独嵌入原图，不经过备注页画布再压一次，清晰度和"一页一张"一样
    if (first) images.push({ jpeg, pxW, pxH, x: MARGIN, y: MARGIN, w: slideW, h: slideH });
    pages.push({ width: A4.w, height: A4.h, images });
    first = false;
  } while (at < lines.length);
  return pages;
}
