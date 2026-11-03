import * as THREE from 'three';
import type { VideoObject } from '../../core/model/types';
import { videoStateAt, type VideoFrameState } from '../../core/objects/media';
import { loadImage, loadVideoUrl } from '../assets';
import type { LookStyle } from '../look';
import { canvasTexture } from '../kit/canvas';
import type { BuiltObject } from './build';
import type { ObjectContext } from './media';
import { makeSheet, paddingFor, roundRectPath, sheetMesh, useShadow } from './paint';

/** 播放中和页面时间差多少秒以上才跳过去对齐（小的偏差让它自己追上，免得一直卡顿） */
const LIVE_DRIFT = 0.35;
/** 停着时差多少秒以上就跳到该停的那一帧 */
const PAUSED_DRIFT = 0.04;
/** 导出时等视频加载、跳帧的最长时间（毫秒），超时就用当时的画面，不卡死导出 */
const WAIT_MS = 8000;

/** 框里显示视频画面的那一块（舞台单位，原点在框中心，y 向上），以及贴图里取哪一块（0～1） */
interface Placement {
  w: number;
  h: number;
  repeat: [number, number];
  offset: [number, number];
}

/** cover：等比放大铺满框、居中裁掉多余的；contain：完整放下、居中 */
function placement(o: VideoObject, aspect: number): Placement {
  const box = o.w / o.h;
  if (o.fit === 'contain') {
    return aspect > box
      ? { w: o.w, h: o.w / aspect, repeat: [1, 1], offset: [0, 0] }
      : { w: o.h * aspect, h: o.h, repeat: [1, 1], offset: [0, 0] };
  }
  if (aspect > box) { const k = box / aspect; return { w: o.w, h: o.h, repeat: [k, 1], offset: [(1 - k) / 2, 0] }; }
  const k = aspect / box;
  return { w: o.w, h: o.h, repeat: [1, k], offset: [0, (1 - k) / 2] };
}

/** 圆角矩形的透明度贴图（白色 = 显示），视频画面按它裁出圆角 */
function roundMask(w: number, h: number, r: number): THREE.Texture | null {
  if (r <= 0) return null;
  const px = Math.min(256, 1024 / Math.max(w, h));
  const c = document.createElement('canvas');
  c.width = Math.max(2, Math.round(w * px));
  c.height = Math.max(2, Math.round(h * px));
  const g = c.getContext('2d')!;
  g.fillStyle = '#000';
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = '#fff';
  g.fill(roundRectPath(c.width, c.height, Math.min(r * px, c.width / 2, c.height / 2)));
  return canvasTexture(c);
}

function waitFor(v: HTMLVideoElement, event: 'seeked' | 'loadeddata'): Promise<void> {
  return new Promise((resolve) => {
    const done = () => { clearTimeout(timer); v.removeEventListener(event, done); v.removeEventListener('error', done); resolve(); };
    const timer = setTimeout(done, WAIT_MS);
    v.addEventListener(event, done, { once: true });
    v.addEventListener('error', done, { once: true });
  });
}

/**
 * 视频元素：底下是封面（带圆角、投影，画在一张贴图上），上面一层是视频画面（视频贴图 + 圆角遮罩）。
 * 视频能播之前、找不到文件时、以及缩略图 / PDF 里，看到的都是封面。
 *
 * 画面是时间的纯函数：ObjectLayer 每帧给出"开始播放以后过了多少秒"，这里按 videoStateAt 换成视频该在第几秒——
 * 编辑和放映时视频真的在播，偏了才跳；导出时每一帧都跳到准确的位置，等跳好再画（settle）。
 */
export async function buildVideo(o: VideoObject, style: LookStyle, ctx: ObjectContext): Promise<BuiltObject> {
  const group = new THREE.Group();
  const opacity = o.opacity ?? 1;
  const poster = o.poster ? await loadImage(o.poster) : undefined;
  const aspect = poster ? poster.naturalWidth / poster.naturalHeight : o.w / o.h;
  const place = placement(o, aspect);
  const radius = Math.min(o.radius ?? 0, place.w / 2, place.h / 2);

  // 封面（和投影）
  const sheet = makeSheet(o.w, o.h, paddingFor(undefined, o.shadow));
  const { g, px } = sheet;
  const x = ((o.w - place.w) / 2) * px, y = ((o.h - place.h) / 2) * px, W = place.w * px, H = place.h * px;
  const off = useShadow(g, o.shadow, style, px);
  const frame = roundRectPath(W, H, radius * px);
  g.save();
  g.translate(x, y);
  g.fillStyle = '#000';
  g.fill(frame);
  off();
  g.clip(frame);
  if (poster) {
    const sw = poster.naturalWidth * place.repeat[0], sh = poster.naturalHeight * place.repeat[1];
    g.drawImage(poster, poster.naturalWidth * place.offset[0], poster.naturalHeight * place.offset[1], sw, sh, 0, 0, W, H);
  }
  g.restore();
  group.add(sheetMesh(sheet, opacity));

  if (ctx.media === 'poster') return { object: group, w: o.w, h: o.h };
  const url = await loadVideoUrl(o.src);
  if (!url) return { object: group, w: o.w, h: o.h };

  const video = document.createElement('video');
  video.preload = 'auto';
  video.playsInline = true;
  video.crossOrigin = 'anonymous';
  video.muted = !ctx.audio || !!o.muted;
  video.src = url;
  const texture = new THREE.VideoTexture(video);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.repeat.set(...place.repeat);
  texture.offset.set(...place.offset);
  const mask = roundMask(place.w, place.h, radius);
  const mat = new THREE.MeshBasicMaterial({ map: texture, alphaMap: mask, transparent: true, depthWrite: false, opacity });
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(place.w, place.h), mat);
  screen.position.z = 0.0005;
  screen.visible = false;
  group.add(screen);

  const loaded = waitFor(video, 'loadeddata').then(() => { screen.visible = video.readyState >= 2; });
  if (ctx.media === 'frames') await loaded;

  let pending: Promise<void> = Promise.resolve();
  let lastLocal: number | null | undefined;
  const seek = (time: number) => {
    video.currentTime = time;
    pending = waitFor(video, 'seeked').then(() => { texture.needsUpdate = true; screen.visible = video.readyState >= 2; });
  };

  const live = (s: VideoFrameState, advancing: boolean) => {
    if (s.playing && advancing) {
      if (video.paused) {
        if (Math.abs(video.currentTime - s.time) > PAUSED_DRIFT) video.currentTime = s.time;
        video.play().catch(() => {
          // 浏览器不让有声音的视频自己播（还没点过页面）：静音再播
          video.muted = true;
          video.play().catch(() => {});
        });
      } else if (Math.abs(video.currentTime - s.time) > LIVE_DRIFT) video.currentTime = s.time;
      return;
    }
    if (!video.paused) video.pause();
    if (!video.seeking && Math.abs(video.currentTime - s.time) > PAUSED_DRIFT) seek(s.time);
  };

  return {
    object: group,
    w: o.w,
    h: o.h,
    media(local) {
      const s = videoStateAt(o, local);
      if (ctx.media === 'frames') {
        if (Math.abs(video.currentTime - s.time) > 1e-3) seek(s.time);
        return;
      }
      // 页面时间停着（编辑时暂停、拖到某一刻）：视频也停在那一帧
      const advancing = local !== null && lastLocal !== undefined && lastLocal !== null && local > lastLocal;
      lastLocal = local;
      live(s, advancing);
    },
    settle: () => pending,
    release() {
      video.pause();
      video.removeAttribute('src');
      video.load();
      mask?.dispose();
    },
  };
}
