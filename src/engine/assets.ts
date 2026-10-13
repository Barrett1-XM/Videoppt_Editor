/** 图片资源加载（带缓存）。以后换成云端素材库，只需要改这里。 */
const cache = new Map<string, Promise<HTMLImageElement | undefined>>();

export function loadImage(src: string): Promise<HTMLImageElement | undefined> {
  if (!src) return Promise.resolve(undefined);
  let p = cache.get(src);
  if (!p) {
    p = new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(undefined);
      img.src = src;
    });
    cache.set(src, p);
  }
  return p;
}
