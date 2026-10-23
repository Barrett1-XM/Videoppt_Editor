import { useEffect, useRef, useState } from 'react';
import { Engine, holdTime } from '../../engine';
import type { Presentation } from '../../core/model/types';
import { styledSlide } from '../../core/templates';

let shared: Engine | undefined;
function engine() {
  if (!shared) {
    const c = document.createElement('canvas');
    shared = new Engine(c, 384, 216, { preserveDrawingBuffer: true });
  }
  return shared;
}

/** 给每一页渲染一张缩略图（取定格帧，即入场动画结束后的画面），内容或风格变了才重画 */
export function useThumbnails(doc: Presentation) {
  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  const cache = useRef(new Map<string, string>());
  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(async () => {
      const e = engine();
      const next: Record<string, string> = {};
      for (const raw of doc.slides) {
        if (cancelled) return;
        const s = styledSlide(doc, raw);
        const { id: _id, transition: _tr, ...look } = s; // 转场不影响定格帧
        const key = JSON.stringify([look, doc.theme]);
        let url = cache.current.get(key);
        if (!url) {
          const plan = { main: { slide: s, t: holdTime(s.duration), fade: 1 } };
          await e.prepare(plan, doc.theme);
          if (cancelled) return;
          e.renderPlan(plan);
          url = e.canvas.toDataURL('image/jpeg', 0.8);
          cache.current.set(key, url);
        }
        next[raw.id] = url;
      }
      if (!cancelled) setThumbs(next);
    }, 400);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [doc]);
  return thumbs;
}
