import { useEffect, useState } from 'react';
import { Engine, holdTime, type ScreenRect, type TextLineRect } from '../../engine';
import type { Presentation, Slide } from '../../core/model/types';
import { styledSlide } from '../../core/templates';
import { deckChrome, type SlideChrome } from '../../core/footer';
import { deckAspect, framePixels } from '../../core/layout/aspect';
import { LAYOUT_PLAYBACK } from '../../core/builds';

/** 缩略图是成片的 1/5（16:9 时 384 × 216） */
const THUMB_SCALE = 0.2;

let shared: Engine | undefined;
function engine() {
  if (!shared) {
    const c = document.createElement('canvas');
    shared = new Engine(c, 384, 216, { preserveDrawingBuffer: true });
  }
  return shared;
}

/** 所有缩略图共用一个引擎，渲染必须排队，否则两处同时渲染会互相覆盖画面 */
let queue: Promise<unknown> = Promise.resolve();
const cache = new Map<string, string>();

/**
 * 一页的缩略图（定格帧，即入场动画结束后的画面），按内容和风格缓存。
 * chrome 是这一页的页码、页脚、Logo（缩略图和放映画面一样带着它们）。
 */
export function renderThumbnail(doc: Presentation, raw: Slide, chrome?: SlideChrome): Promise<string> {
  const s = styledSlide(doc, raw);
  const { id: _id, transition: _tr, notes: _notes, builds: _builds, ...look } = s; // 转场、备注、点击动画不影响定格帧
  const aspect = deckAspect(doc);
  const key = JSON.stringify([look, doc.theme, chrome, aspect]);
  const hit = cache.get(key);
  if (hit) return Promise.resolve(hit);
  const job = queue.then(async () => {
    const again = cache.get(key);
    if (again) return again;
    const e = engine();
    const { width, height } = framePixels(aspect, THUMB_SCALE);
    if (e.canvas.width !== width || e.canvas.height !== height) e.setSize(width, height);
    const plan = { main: { slide: s, t: holdTime(s.duration), fade: 1, builds: LAYOUT_PLAYBACK } };
    await e.prepare(plan, doc.theme, () => chrome);
    e.renderPlan(plan);
    const url = e.canvas.toDataURL('image/jpeg', 0.8);
    cache.set(key, url);
    return url;
  });
  queue = job.catch(() => {});
  return job;
}

/**
 * 量出一页里各个效果元素定格时在画面上的位置（画面比例 0～1，左上角原点）。拆成自由元素时用：
 * 按这里量到的位置摆放拆出来的文字和图片。和缩略图共用一个引擎，同样要排队。
 */
export interface MeasuredElement {
  rect: ScreenRect;
  /** 元素里每一行字的矩形和字号（见 SlideView.textLineRects） */
  lines: TextLineRect[];
}

export function measureElements(doc: Presentation, raw: Slide): Promise<Map<string, MeasuredElement>> {
  const s = styledSlide(doc, raw);
  const job = queue.then(async () => {
    const e = engine();
    const { width, height } = framePixels(deckAspect(doc), THUMB_SCALE);
    if (e.canvas.width !== width || e.canvas.height !== height) e.setSize(width, height);
    const plan = { main: { slide: s, t: holdTime(s.duration), fade: 1, builds: LAYOUT_PLAYBACK } };
    await e.prepare(plan, doc.theme);
    e.renderPlan(plan);
    const out = new Map<string, MeasuredElement>();
    for (const ref of e.view.itemRefs()) {
      const rect = e.view.itemRect(ref);
      if (rect) out.set(ref, { rect, lines: e.view.textLineRects(ref) });
    }
    return out;
  });
  queue = job.catch(() => {});
  return job;
}

/** 给每一页渲染一张缩略图，内容或风格变了才重画 */
export function useThumbnails(doc: Presentation) {
  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(async () => {
      const next: Record<string, string> = {};
      const chrome = deckChrome(doc);
      for (const s of doc.slides) {
        if (cancelled) return;
        next[s.id] = await renderThumbnail(doc, s, chrome(s.id));
      }
      if (!cancelled) setThumbs(next);
    }, 400);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [doc]);
  return thumbs;
}
