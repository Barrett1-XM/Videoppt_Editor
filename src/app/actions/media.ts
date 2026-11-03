import { createModel, createVideo, VIDEO_LENGTH_MAX, VIDEO_MAX_MB } from '../../core/objects';
import { ASSET_PREFIX } from '../../core/music/catalog';
import type { EditorStore } from '../../core/store/EditorStore';
import { AssetStore } from '../../services/storage/assetStore';
import { insertAtCenter } from './objects';

/**
 * 插入视频、3D 模型：文件存进本机素材库（文档里只记 "asset:<id>"，保存工程文件、导出放映文件时一起打包），
 * 视频顺便量出时长和画面比例、截一帧做封面。读不了的文件抛出给人看的错误信息。
 */

/** 3D 模型文件的大小上限 */
export const MODEL_MAX_MB = 50;
/** 封面的最长边（像素） */
const POSTER_MAX = 960;

export interface VideoFileInfo {
  src: string;
  length: number;
  width: number;
  height: number;
  poster?: string;
}

/** 读视频：检查格式和大小 → 量时长和尺寸 → 截封面 → 存进素材库 */
export async function readVideoFile(file: File): Promise<VideoFileInfo> {
  if (!file.type.startsWith('video/') && !/\.(mp4|webm|mov|m4v)$/i.test(file.name)) throw new Error('请选择视频文件（MP4、WebM 或 MOV）。');
  if (file.size > VIDEO_MAX_MB * 1024 * 1024) throw new Error(`视频不能超过 ${VIDEO_MAX_MB} MB，可以先压缩一下或者剪短。`);
  const url = URL.createObjectURL(file);
  try {
    const video = document.createElement('video');
    video.preload = 'auto';
    video.muted = true;
    video.playsInline = true;
    video.src = url;
    await new Promise<void>((resolve, reject) => {
      video.onloadedmetadata = () => resolve();
      video.onerror = () => reject(new Error('这个视频浏览器播放不了。请换成 H.264 编码的 MP4 或 WebM；Chrome 播放不了 H.264 时可以用 Edge、Safari。'));
    });
    const length = video.duration;
    if (!Number.isFinite(length) || length <= 0) throw new Error('量不出这个视频的时长，请换一个文件试试。');
    if (length > VIDEO_LENGTH_MAX) throw new Error('视频太长了（超过 1 小时），请剪出要用的那一段再插入。');
    const poster = await capturePoster(video, Math.min(0.5, length / 3));
    const id = await AssetStore.put(file, file.name);
    return { src: ASSET_PREFIX + id, length, width: video.videoWidth, height: video.videoHeight, poster };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** 跳到第 at 秒截一帧，缩到最长边 POSTER_MAX，存成 JPEG。截不到（解码失败、超时）返回 undefined */
async function capturePoster(video: HTMLVideoElement, at: number): Promise<string | undefined> {
  try {
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('timeout')), 8000);
      video.onseeked = () => { clearTimeout(timer); resolve(); };
      video.currentTime = at;
    });
    const k = Math.min(1, POSTER_MAX / Math.max(video.videoWidth, video.videoHeight));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(video.videoWidth * k));
    c.height = Math.max(1, Math.round(video.videoHeight * k));
    c.getContext('2d')!.drawImage(video, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.82);
  } catch {
    return undefined;
  }
}

export async function insertVideoFile(store: EditorStore, file: File, at?: [number, number]) {
  const v = await readVideoFile(file);
  insertAtCenter(store, [createVideo(v.src, v.length, v.width, v.height, v.poster)], '插入视频', at);
}

/** .glb 文件开头的 4 个字节是 "glTF" */
async function isGlb(file: File): Promise<boolean> {
  const head = new Uint8Array(await file.slice(0, 4).arrayBuffer());
  return String.fromCharCode(...head) === 'glTF';
}

/** 读 3D 模型：检查大小和格式，存进素材库，返回 "asset:<id>" */
export async function readModelFile(file: File): Promise<string> {
  if (file.size > MODEL_MAX_MB * 1024 * 1024) throw new Error(`模型文件不能超过 ${MODEL_MAX_MB} MB。`);
  if (!(await isGlb(file))) throw new Error('请选择 .glb 格式的模型（二进制 glTF）。.gltf、.obj、.fbx 可以先用 Blender 导出成 .glb。');
  return ASSET_PREFIX + (await AssetStore.put(file, file.name));
}

export async function insertModelFile(store: EditorStore, file: File) {
  insertAtCenter(store, [createModel(await readModelFile(file))], '插入 3D 模型');
}

export function insertSampleModel(store: EditorStore) {
  insertAtCenter(store, [createModel()], '插入 3D 模型');
}
