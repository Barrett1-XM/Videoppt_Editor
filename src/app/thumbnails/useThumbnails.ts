import { useEffect, useRef, useState } from 'react';
import { Engine, holdTime } from '../../engine';
import type { Presentation } from '../../core/model/types';

let shared: Engine | undefined;
function engine() {
  if (!shared) {
    const c = document.createElement('canvas');
    shared = new Engine(c, 384, 216, { preserveDrawingBuffer: true });
  }
  return shared;
}

/** 给每一页渲染一张缩略图（取定格帧，即入场动画结束后的画面），内容或布局变了才重画 */
export function useThumbnails(doc: Presentation) {
  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  const cache = useRef(new Map<string, string>());
  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(async () => {
      const e = engine();
      const next: Record<string, string> = {};
      for (const s of doc.slides) {
        if (cancelled) return;
        const key = JSON.stringify([s.effect, s.props, s.elements, s.motions, s.duration, doc.theme]);
        let url = cache.current.get(key);
        if (!url) {
          await e.load(s, doc.theme);
          if (cancelled) return;
          e.render(holdTime(s.duration), 1);
          url = e.canvas.toDataURL('image/jpeg', 0.8);
          cache.current.set(key, url);
        }
        next[s.id] = url;
      }
      if (!cancelled) setThumbs(next);
    }, 400);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [doc]);
  return thumbs;
}
