import * as THREE from 'three';
import type { SlideBackground } from '../core/model/types';
import { gradientVector } from '../core/background/background';
import { framePixels } from '../core/layout/aspect';
import { loadImage } from './assets';
import { blurCanvas } from './kit/blur';
import type { LookStyle } from './look';

/**
 * 页面背景贴图（scene.background，铺满画面、不跟镜头动）。没有设置时用画面风格自己的背景。
 * 图片背景在这里一次画好（铺满、模糊、压暗），播放时不再有额外开销。
 */

/** 图片背景画布的大小：和导出的成片一致（16:9 时 1920 × 1080），背景不会比成片糊 */
const IMAGE_SCALE = 1;
/** 纯色、渐变用小一点的画布就够了（渐变是平滑的，放大不会看出来） */
const FLAT_SCALE = 512 / 1920;
/** 模糊在 1/4 大小的画布上做 */
const BLUR_SCALE = 0.25;
/** 模糊拉满时的半径（缩小后的像素；换算到 1080p 约 80 像素） */
const BLUR_RADIUS = 20;

/** aspect 是画面的宽高比：贴图按它画，铺满画面时不会被拉伸 */
export async function backgroundTexture(bg: SlideBackground | undefined, style: LookStyle, aspect: number): Promise<THREE.Texture> {
  if (!bg) return style.backgroundTexture(aspect);
  const image = bg.kind === 'image' ? await loadImage(bg.src) : undefined;
  const { width: W, height: H } = framePixels(aspect, image ? IMAGE_SCALE : FLAT_SCALE);
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  switch (bg.kind) {
    case 'color':
      g.fillStyle = style.color(bg.color);
      g.fillRect(0, 0, W, H);
      break;
    case 'gradient': {
      // 渐变线穿过画面中心，长度刚好让两个角落分别落在起点和终点上
      const [dx, dy] = gradientVector(bg.angle);
      const half = (Math.abs(dx) * W + Math.abs(dy) * H) / 2;
      const lin = g.createLinearGradient(W / 2 - dx * half, H / 2 - dy * half, W / 2 + dx * half, H / 2 + dy * half);
      lin.addColorStop(0, style.color(bg.from));
      lin.addColorStop(1, style.color(bg.to));
      g.fillStyle = lin;
      g.fillRect(0, 0, W, H);
      break;
    }
    case 'image':
      // 图片读不出来（损坏、被删）时退回风格的底色，不要黑屏
      g.fillStyle = style.def.background.top;
      g.fillRect(0, 0, W, H);
      if (image) drawCover(g, image, W, H, bg.blur ?? 0);
      if (bg.dim) {
        g.globalAlpha = bg.dim;
        g.fillStyle = style.def.background.top;
        g.fillRect(0, 0, W, H);
        g.globalAlpha = 1;
      }
      break;
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * 图片铺满画布（居中裁切）。模糊在一张缩小的画布上做（快，而且效果和在大图上用大半径模糊一样），
 * 再平滑地放大回来；模糊过的图放大不会看出像素。
 */
function drawCover(g: CanvasRenderingContext2D, img: HTMLImageElement, W: number, H: number, blur: number) {
  const k = Math.max(W / img.naturalWidth, H / img.naturalHeight);
  const w = img.naturalWidth * k, h = img.naturalHeight * k;
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = 'high';
  if (blur <= 0) {
    g.drawImage(img, (W - w) / 2, (H - h) / 2, w, h);
    return;
  }
  const small = document.createElement('canvas');
  small.width = Math.round(W * BLUR_SCALE);
  small.height = Math.round(H * BLUR_SCALE);
  const s = small.getContext('2d', { willReadFrequently: true })!;
  s.imageSmoothingEnabled = true;
  s.imageSmoothingQuality = 'high';
  s.drawImage(img, ((W - w) / 2) * BLUR_SCALE, ((H - h) / 2) * BLUR_SCALE, w * BLUR_SCALE, h * BLUR_SCALE);
  blurCanvas(small, blur * BLUR_RADIUS);
  g.drawImage(small, 0, 0, W, H);
}
