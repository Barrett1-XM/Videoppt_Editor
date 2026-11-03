import * as THREE from 'three';
import type { ModelObject } from '../../core/model/types';
import { modelPoseAt } from '../../core/objects/media';
import { loadModel } from '../assets';
import { contactShadow, disposeTree, fitModel, placeholderSpeaker, studioLights } from '../kit';
import type { LookStyle } from '../look';
import type { BuiltObject } from './build';
import type { ObjectContext } from './media';

/** 离屏贴图每个舞台单位的像素、最长边 */
const MODEL_PX = 260;
const MODEL_TEXTURE_MAX = 2048;
/** 小场景的镜头视角（度）：窄一点，透视不夸张，像产品摄影 */
const FOV = 24;
/** 模型占框的比例：转起来、俯仰时不出框 */
const FILL = 0.86;

/**
 * 3D 模型元素：模型在自己的小场景里（自己的灯光、镜头）画到一张离屏贴图上，再像图片一样贴在一个平面上。
 * 这样它和别的自由元素一样参与叠放顺序、入场动画、平滑切换、透明度，灯光也不会影响到页面别的东西。
 * 转角是时间的纯函数（modelPoseAt），只在转角或大小变了时才重画贴图。
 */
export async function buildModel(o: ModelObject, style: LookStyle, ctx: ObjectContext): Promise<BuiltObject> {
  const group = new THREE.Group();
  const { renderer, environment } = ctx;
  if (!renderer || !environment) return { object: group, w: o.w, h: o.h };

  const model = (await loadModel(o.src)) ?? placeholderSpeaker(style, environment);
  const scene = new THREE.Scene();
  const fitted = fitModel(model, o.w * FILL, o.h * FILL, environment, style.tone === 'dark' ? 0.9 : 1.05);
  const pivot = new THREE.Group();
  fitted.object.position.y -= fitted.h / 2; // fitModel 让底面落在 0，这里改成中心在原点
  pivot.add(fitted.object);
  scene.add(pivot);
  scene.add(studioLights(style).group);
  if (o.ground !== false) {
    const shadow = contactShadow(Math.max(fitted.w, 0.5) * 1.4, Math.max(fitted.w, 0.5) * 0.9, style);
    shadow.mesh.position.y = -fitted.h / 2 + 0.002;
    pivot.add(shadow.mesh);
  }

  const camera = new THREE.PerspectiveCamera(FOV, o.w / o.h, 0.05, 200);
  const dist = (o.h / 2) / Math.tan(THREE.MathUtils.degToRad(FOV / 2));
  const px = Math.min(MODEL_PX, MODEL_TEXTURE_MAX / Math.max(o.w, o.h));
  // 渲染到离屏目标时 three 输出的是线性颜色（不做 sRGB 编码），所以用半精度浮点存，贴图按线性颜色读，
  // 最后画到屏幕时和页面别的东西一起做 sRGB 编码；8 位存线性颜色暗部会有色带
  const target = new THREE.WebGLRenderTarget(Math.max(2, Math.round(o.w * px)), Math.max(2, Math.round(o.h * px)),
    { samples: 4, type: THREE.HalfFloatType });
  const mat = new THREE.MeshBasicMaterial({ map: target.texture, transparent: true, depthWrite: false, opacity: o.opacity ?? 1, premultipliedAlpha: true });
  group.add(new THREE.Mesh(new THREE.PlaneGeometry(o.w, o.h), mat));

  const clear = new THREE.Color();
  let drawn = '';
  const draw = (t: number) => {
    const { yaw, pitch } = modelPoseAt(o, t);
    const key = `${yaw.toFixed(2)}|${pitch}`;
    if (key === drawn) return;
    drawn = key;
    pivot.rotation.y = THREE.MathUtils.degToRad(yaw);
    const p = THREE.MathUtils.degToRad(pitch);
    camera.position.set(0, Math.sin(p) * dist, Math.cos(p) * dist);
    camera.lookAt(0, 0, 0);
    // 画到离屏贴图，画完把渲染器的状态还原（当前的渲染目标、清屏颜色）
    const prevTarget = renderer.getRenderTarget();
    const prevAlpha = renderer.getClearAlpha();
    renderer.getClearColor(clear);
    renderer.setRenderTarget(target);
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    renderer.render(scene, camera);
    renderer.setRenderTarget(prevTarget);
    renderer.setClearColor(clear, prevAlpha);
  };
  draw(0);

  return {
    object: group,
    w: o.w,
    h: o.h,
    animate: (t) => draw(t),
    release: () => {
      target.dispose();
      disposeTree(scene);
    },
  };
}
