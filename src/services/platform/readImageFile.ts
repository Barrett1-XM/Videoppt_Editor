/** 读入图片并缩到最长边 maxSide 像素（缺省 1600，页面背景用 1920 和成片一样清楚），避免本地存储被撑爆 */
export function readImageFile(file: File, maxSide = 1600): Promise<string> {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onerror = () => reject(fr.error);
    fr.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('图片无法读取'));
      img.onload = () => {
        const k = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
        const c = document.createElement('canvas');
        c.width = Math.round(img.naturalWidth * k);
        c.height = Math.round(img.naturalHeight * k);
        c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
        const png = file.type === 'image/png' || file.type === 'image/svg+xml' || file.type === 'image/webp';
        resolve(png ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', 0.9));
      };
      img.src = String(fr.result);
    };
    fr.readAsDataURL(file);
  });
}
