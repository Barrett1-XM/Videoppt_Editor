import type * as THREE from 'three';
import type { SlideProps } from '../core/model/types';

/** 引擎交给效果的上下文 */
export interface EffectContext {
  camera: THREE.PerspectiveCamera;
  accent: THREE.Color;
  /** 已加载好的图片（键是 props 里 image 类型字段的名字） */
  images: Record<string, HTMLImageElement | undefined>;
}

/**
 * 效果实例。核心约定：update(t) 必须是时间 t 的纯函数——
 * 给定同一个 t，画面完全相同。这样预览、放映、导出用的是同一份代码，结果一致。
 */
export interface EffectInstance {
  root: THREE.Object3D;
  update(t: number): void;
  dispose(): void;
}

export interface EffectRenderer {
  type: string;
  create(ctx: EffectContext, props: SlideProps): EffectInstance;
}
