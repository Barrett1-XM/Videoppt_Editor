/** 缩图时保留透明度的格式（存成 PNG）；其他的存成 JPEG */
const KEEPS_ALPHA = new Set(['image/png', 'image/svg+xml', 'image/webp', 'image/gif']);

/** 把一张图（任何浏览器能显示的地址）缩到最长边 maxSide 像素，返回 data URL */
function shrink(src: string, mime: string, maxSide: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onerror = () => reject(new Error('图片无法读取'));
    img.onload = () => {
      const k = Math.min(1, maxSide / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round((img.naturalWidth || maxSide) * k));
      c.height = Math.max(1, Math.round((img.naturalHeight || maxSide) * k));
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
      resolve(KEEPS_ALPHA.has(mime) ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', 0.9));
    };
    img.src = src;
  });
}

/** 读入图片并缩到最长边 maxSide 像素（缺省 1600，页面背景用 1920 和成片一样清楚），避免本地存储被撑爆 */
export function readImageFile(file: File, maxSide = 1600): Promise<string> {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onerror = () => reject(fr.error);
    fr.onload = () => shrink(String(fr.result), file.type, maxSide).then(resolve, reject);
    fr.readAsDataURL(file);
  });
}

/** 文件里带的图片字节（导入 PowerPoint 时）同样缩小；浏览器显示不了时返回 undefined */
export async function readImageBytes(bytes: Uint8Array, mime: string, maxSide = 1600): Promise<string | undefined> {
  const url = URL.createObjectURL(new Blob([bytes], { type: mime }));
  try {
    return await shrink(url, mime, maxSide);
  } catch {
    return undefined;
  } finally {
    URL.revokeObjectURL(url);
  }
}
