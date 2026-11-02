import { useEffect, useState } from 'react';
import { loadImage } from '../../engine/assets';
import type { Size } from '../../core/objects';

/** 图片的原始像素大小（裁剪换算要用）。加载完成前、读不出来时是 null。和渲染共用一份图片缓存 */
export function useImageSize(src: string): Size | null {
  const [size, setSize] = useState<{ src: string; size: Size | null } | null>(null);
  useEffect(() => {
    let alive = true;
    void loadImage(src).then((img) => {
      if (alive) setSize({ src, size: img ? { w: img.naturalWidth, h: img.naturalHeight } : null });
    });
    return () => { alive = false; };
  }, [src]);
  return size?.src === src ? size.size : null;
}
