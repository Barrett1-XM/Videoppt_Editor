import * as THREE from 'three';
import type { SlideObject } from '../../core/model/types';
import type { LookStyle } from '../look';
import { disposeTree } from '../kit/dispose';
import { studioEnvironment } from '../studio';
import { buildObject } from './build';

/**
 * 把一个自由元素单独画成透明底的图片（导出 PowerPoint 时，3D 模型这类 PowerPoint 没有的东西变成图片）。
 * 用一个临时的渲染器和正交镜头，画法和画面上完全一样；画完全部释放。
 */
export async function snapshotObject(o: SlideObject & { h: number }, style: LookStyle, pxPerUnit: number): Promise<HTMLCanvasElement> {
  const canvas = document.createElement('canvas');
  const w = Math.max(1, Math.round(o.w * pxPerUnit)), h = Math.max(1, Math.round(o.h * pxPerUnit));
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setSize(w, h, false);
  renderer.setClearColor(0x000000, 0);
  try {
    const built = await buildObject(o, style, { context: { renderer, environment: studioEnvironment(renderer), media: 'poster', audio: false } });
    const scene = new THREE.Scene();
    scene.add(built.object);
    const cam = new THREE.OrthographicCamera(-o.w / 2, o.w / 2, o.h / 2, -o.h / 2, -10, 10);
    built.animate?.(0);
    renderer.setRenderTarget(null);
    renderer.render(scene, cam);
    // 读出来放进普通画布，渲染器释放以后图片还在
    const out = document.createElement('canvas');
    out.width = w;
    out.height = h;
    out.getContext('2d')!.drawImage(canvas, 0, 0);
    built.release?.();
    disposeTree(built.object);
    return out;
  } finally {
    renderer.dispose();
  }
}
