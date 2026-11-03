import type { Presentation, Slide } from '../../core/model/types';
import { styledSlide } from '../../core/templates';
import { deckChrome, noChrome } from '../../core/footer';
import { Engine, holdTime } from '../../engine';
import { LAYOUT_PLAYBACK } from '../../core/builds';

/**
 * 每一页的定格画面（入场动画播完、停住的那一帧），PDF、PPTX 导出用。
 * 和缩略图、放映画面是同一套渲染，所以导出的样子就是放映时停住的样子。
 */
export interface StillOptions {
  width: number;
  height: number;
  /** 画不画自由元素。导出可编辑 PPTX 时不画，自由元素另外转成 PowerPoint 的对象 */
  objects?: boolean;
  /** 画不画页码、页脚、Logo */
  chrome?: boolean;
  /** JPEG 质量 0～1 */
  quality?: number;
  signal?: AbortSignal;
  onProgress?: (done: number, total: number) => void;
}

export interface Still {
  slide: Slide;
  jpeg: Uint8Array;
}

/** 依次渲染每一页，返回 JPEG。一个引擎从头用到尾，渲染完释放 */
export async function renderStills(doc: Presentation, o: StillOptions): Promise<Still[]> {
  const canvas = document.createElement('canvas');
  const engine = new Engine(canvas, o.width, o.height, { preserveDrawingBuffer: true });
  const chrome = o.chrome === false ? noChrome : deckChrome(doc);
  const out: Still[] = [];
  try {
    for (const [i, raw] of doc.slides.entries()) {
      if (o.signal?.aborted) throw new DOMException('已取消', 'AbortError');
      const styled = styledSlide(doc, raw);
      const slide = o.objects === false ? withoutObjects(styled) : styled;
      // 导出图片、PDF 是每页的完整画面：点击动画不播，所有东西都在
      const plan = { main: { slide, t: holdTime(slide.duration), fade: 1, builds: LAYOUT_PLAYBACK } };
      await engine.prepare(plan, doc.theme, chrome);
      engine.renderPlan(plan);
      out.push({ slide: raw, jpeg: await canvasJpeg(canvas, o.quality ?? 0.92) });
      o.onProgress?.(i + 1, doc.slides.length);
      await new Promise((r) => setTimeout(r, 0)); // 让界面有机会刷新进度
    }
    return out;
  } finally {
    engine.dispose();
  }
}

function withoutObjects(s: Slide): Slide {
  const { objects: _objects, ...rest } = s;
  return rest;
}

export async function canvasJpeg(canvas: HTMLCanvasElement, quality: number): Promise<Uint8Array> {
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
  if (!blob) throw new Error('画面没能转成图片');
  return new Uint8Array(await blob.arrayBuffer());
}
