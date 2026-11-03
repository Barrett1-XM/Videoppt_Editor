import type * as THREE from 'three';

/**
 * 视频、3D 模型这类"会动的素材"元素需要的运行环境。由 Engine 按用途给出：
 * - live：编辑画布、放映。视频真的在播（和页面时间对齐，偏了就跳过去）；
 * - frames：导出视频。每一帧先把视频跳到这一刻（等它跳好）再画，保证逐帧准确；
 * - poster：缩略图、PDF、PowerPoint 的图片。视频只画封面，不加载视频文件。
 */
export type MediaMode = 'live' | 'frames' | 'poster';

export interface ObjectContext {
  /** 3D 模型画到离屏贴图要用渲染器；没有时（单元测试）模型不画 */
  renderer?: THREE.WebGLRenderer;
  /** 棚拍环境贴图（模型的金属、塑料反光） */
  environment?: THREE.Texture;
  media: MediaMode;
  /** 视频可以出声（只有放映的观众画面） */
  audio: boolean;
}

export const POSTER_CONTEXT: ObjectContext = { media: 'poster', audio: false };
