/**
 * 画布模糊：三遍盒式模糊近似高斯模糊（每遍横竖各一次）。canvas 自带的 filter 不是每个浏览器都支持，
 * 而且会把边缘外的透明像素混进来让边发暗；这里采样越界时取最近的边缘像素，所以边缘不会发暗，
 * 各浏览器结果一样（导出视频的每一帧也一样）。radius 是像素。
 */
export function blurCanvas(c: HTMLCanvasElement, radius: number) {
  const r = Math.max(0, Math.round(radius));
  if (!r) return;
  const g = c.getContext('2d')!;
  const img = g.getImageData(0, 0, c.width, c.height);
  const { width: w, height: h, data } = img;
  const tmp = new Uint8ClampedArray(data.length);
  for (let pass = 0; pass < 3; pass++) {
    boxPass(data, tmp, w, h, r, 4, w * 4); // 横向：沿一行走，步长 4（一个像素）
    boxPass(tmp, data, h, w, r, w * 4, 4); // 竖向：沿一列走，步长一整行
  }
  g.putImageData(img, 0, 0);
}

/**
 * 一遍一维盒式模糊。把图看成 lines 条线，每条 len 个像素：第 i 条线的起点偏移 i * lineStep，
 * 线上相邻像素相差 step 字节。滑动窗口求和，每个像素 O(1)。
 */
function boxPass(src: Uint8ClampedArray, dst: Uint8ClampedArray, len: number, lines: number, r: number, step: number, lineStep: number) {
  const size = r * 2 + 1;
  const at = (base: number, i: number) => base + Math.min(len - 1, Math.max(0, i)) * step;
  for (let line = 0; line < lines; line++) {
    const base = line * lineStep;
    for (let ch = 0; ch < 4; ch++) {
      let sum = 0;
      for (let i = -r; i <= r; i++) sum += src[at(base, i) + ch];
      for (let i = 0; i < len; i++) {
        dst[base + i * step + ch] = sum / size;
        sum += src[at(base, i + r + 1) + ch] - src[at(base, i - r) + ch];
      }
    }
  }
}
