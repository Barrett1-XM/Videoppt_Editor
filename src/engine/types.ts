import type * as THREE from 'three';
import type { SlideProps } from '../core/model/types';
import type { ElementAnchor } from './elements';
import type { LookStyle } from './look';

/** 引擎交给效果的上下文 */
export interface EffectContext {
  camera: THREE.PerspectiveCamera;
  accent: THREE.Color;
  /** 画面风格：颜色、字体、光晕、背景装饰、对齐都从这里取，不要在效果里写死 */
  style: LookStyle;
  /**
   * 已加载好的图片。键是 image 类型字段的名字；列表里的图片用 imageKey(列表名, 序号, 字段名)
   */
  images: Record<string, HTMLImageElement | undefined>;
  /** 已加载好的 3D 模型（model 类型字段，键是字段名）。是这一页自己的副本，可以随意改材质、加到场景里 */
  models: Record<string, THREE.Object3D | undefined>;
  /** 棚拍环境贴图：金属、玻璃材质的反射（kit/studio.ts 的 withEnvironment）。所有页面共用，不要释放 */
  environment: THREE.Texture;
  /** 画面的宽高比。铺满画面的东西（全屏照片、压暗层）按它定大小，见 kit/compose.ts 的 bleedSize */
  aspect: number;
  /** 这一页的版式（效果元数据 variants 里的 id，已经解析过，不会是未知值） */
  variant: string;
  /**
   * 创建一个用户可以调整（拖动、缩放、隐藏）的元素，key 必须在效果元数据的 elements 里声明过，
   * 而且每个声明过的元素都必须创建。返回的 Group 已经放在 anchor 处：
   * 把元素内容加进去（坐标相对 anchor），再把 Group 加进 root。
   * 不要在 update(t) 里改这个 Group 自身的位置/缩放/可见性——那是用户布局的地盘；动画请作用在它的子对象上。
   */
  element(key: string, anchor?: ElementAnchor): THREE.Group;
  /**
   * 元素自带入场动画应该用的时间。用户给这个元素换了入场动画时，返回一个很大的值，
   * 让效果自带的入场直接处于"已完成"状态，由引擎播放用户选的动画。
   * 只用在"入场"上（淡入、飞入、逐字升起……）；内容本身的动画（数字滚动、柱子升高）继续用 t。
   */
  entranceTime(key: string, t: number): number;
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
