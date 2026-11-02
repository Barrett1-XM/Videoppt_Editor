import * as THREE from 'three';
import type { EffectRenderer } from '../../engine/types';
import {
  seg, lerp, easeOutCubic, easeInOutCubic, disposeTree, SAFE, bleedSize, shadeOverlay,
} from '../../engine/kit';

/**
 * 标题页：开场大字。版式：
 * - center 居中大字：黑场（或底色）里标题逐字升起，扫光划过，装饰线从中间长出
 * - left 靠左大字：标题最多两行贴左，左侧一道竖向色条，镜头从左侧滑入
 * - split 上下分割：大标题在上，一道横线贯穿画面，副标题在线下靠右
 * - image 背景大图：照片铺满画面缓慢推近，暗色渐变托底，白字压在左下
 */
export const render: EffectRenderer = {
  type: 'title',
  create(ctx, props) {
    const root = new THREE.Group();
    const { style, variant } = ctx;
    const onImage = variant === 'image';

    // ---- 背景：照片（背景大图）或风格自带的装饰 ----
    const bg = onImage ? null : style.backdrop(7, 1);
    if (bg) root.add(bg.object);
    const glow = onImage ? null : style.glow(ctx.accent, 9);
    if (glow) {
      glow.mesh.position.set(variant === 'center' ? 0 : -1.5, 0, -2);
      glow.mesh.scale.set(1.6, 0.6, 1);
      root.add(glow.mesh);
    }
    let photo: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial } | null = null;
    let shade: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial } | null = null;
    if (onImage) {
      const z = -1.5, size = bleedSize(z, ctx.aspect);
      photo = style.imagePanel(ctx.images.image, size.w, size.h, { radius: 0, border: false, hint: '在右侧上传背景图', hintAt: [0.74, 0.34], hintSize: 0.6, dark: true });
      photo.mesh.position.z = z;
      root.add(photo.mesh);
      shade = shadeOverlay(size.w, size.h, 'bottom', 0.82);
      shade.mesh.position.z = z + 0.01;
      root.add(shade.mesh);
    }

    // ---- 标题 ----
    const big = variant === 'split' ? 1.15 : variant === 'center' ? 1.05 : 0.95;
    const titleW = variant === 'center' ? 9.6 : 8.6;
    const title = style.headingBlock(String(props.title), big, titleW, {
      maxLines: variant === 'center' ? 1 : 2,
      align: variant === 'center' ? 'center' : 'left',
      ...(onImage ? { gradient: ['#ffffff', '#e4e6ec'] as [string, string] } : {}),
    });
    const left = variant === 'left' ? SAFE.left + 0.42 : SAFE.left;
    const titleX = variant === 'center' ? 0 : left + title.width / 2;
    const titleY = variant === 'center' ? 0.35 : variant === 'left' ? 0.55 : variant === 'split' ? 0.25 + title.height / 2 : -0.7 + title.height / 2;
    const titleEl = ctx.element('title', { x: titleX, y: titleY });
    titleEl.add(title.group);
    root.add(titleEl);
    const titleBottom = titleY - title.height / 2;

    // ---- 副标题 ----
    const sub = style.textBlock(String(props.subtitle), 0.3, variant === 'split' ? 5.6 : 8.6, {
      role: 'muted', spacing: variant === 'center' ? 0.25 : 0.12, maxLines: 1,
      align: variant === 'split' ? 'right' : variant === 'center' ? 'center' : 'left',
      ...(onImage ? { color: 'rgba(255,255,255,0.82)' } : {}),
    });
    const subX = variant === 'center' ? 0 : variant === 'split' ? SAFE.right - sub.width / 2 : left + sub.width / 2;
    const subY = variant === 'center' ? -0.75 : variant === 'split' ? -0.95 : titleBottom - 0.55;
    const subEl = ctx.element('subtitle', { x: subX, y: subY });
    subEl.add(sub.group);
    root.add(subEl);

    // ---- 装饰线：居中时从中间向两边长；靠左是竖条；分割是贯穿的横线；背景图是短横线 ----
    const lineGeo = new THREE.PlaneGeometry(1, 1);
    if (variant === 'left') lineGeo.translate(0, -0.5, 0);
    else if (variant !== 'center') lineGeo.translate(0.5, 0, 0);
    const line = new THREE.Mesh(lineGeo, new THREE.MeshBasicMaterial({ color: ctx.accent, transparent: true, depthWrite: false }));
    const lineLen = variant === 'center' ? Math.min(title.width * 0.6, 5)
      : variant === 'left' ? titleY + title.height / 2 - (subY - 0.2)
        : variant === 'split' ? SAFE.right - SAFE.left : 1.2;
    const lineThick = variant === 'left' ? 0.07 : variant === 'split' ? 0.016 : variant === 'image' ? 0.05 : 0.012;
    const lineAt = variant === 'center' ? { x: 0, y: -0.3 }
      : variant === 'left' ? { x: SAFE.left + 0.035, y: titleY + title.height / 2 }
        : variant === 'split' ? { x: SAFE.left, y: -0.45 } : { x: left, y: titleY + title.height / 2 + 0.35 };
    const lineEl = ctx.element('divider', lineAt);
    lineEl.add(line);
    root.add(lineEl);

    const from: [number, number, number] = variant === 'left' ? [-2.4, 0.2, 11.2] : variant === 'split' ? [0, 0.8, 11.4] : [0, 0, 11];

    return {
      root,
      update(t) {
        const cam = ctx.camera;
        if (onImage) {
          cam.position.set(0, 0, 10);
          cam.lookAt(0, 0, 0);
          const k = easeOutCubic(seg(t, 0, 1.6));
          photo!.mat.opacity = k;
          photo!.mesh.scale.setScalar(lerp(1, 1.06, seg(t, 0, 12)));
          shade!.mat.opacity = k;
        } else if (variant === 'center') {
          cam.position.set(0, 0, 11 - 1.6 * (1 - Math.exp(-t / 3)));
          cam.lookAt(0, 0, 0);
        } else {
          const o = easeInOutCubic(seg(t, 0, 4.5));
          cam.position.set(lerp(from[0], 0, o), lerp(from[1], 0, o), lerp(from[2], 10, o));
          cam.lookAt(lerp(from[0] * 0.4, 0, o), 0, 0);
        }

        bg?.update(t, easeOutCubic(seg(t, 0, 1.5)));
        if (glow) glow.mat.opacity = 0.18 * easeInOutCubic(seg(t, 0.8, 2)) + 0.03 * Math.sin(t * 1.3);

        const tt = ctx.entranceTime('title', t);
        title.revealRise(tt, 0.4, 0.07, 0.9);
        const sw = seg(tt, 1.7, 1.4);
        title.sweep(-7 + 14 * easeInOutCubic(sw), sw > 0 && sw < 1 && !onImage ? 0.9 : 0);

        const lk = easeOutCubic(seg(ctx.entranceTime('divider', t), 1.3, 1.0));
        const lm = line.material as THREE.MeshBasicMaterial;
        if (variant === 'left') line.scale.set(lineThick, Math.max(0.0001, lk * lineLen), 1);
        else line.scale.set(Math.max(0.0001, lk * lineLen), lineThick, 1);
        lm.opacity = lk;

        const sk = easeOutCubic(seg(ctx.entranceTime('subtitle', t), 1.9, 1.2));
        sub.setOpacity(sk);
        sub.group.position.y = -(1 - sk) * 0.15;
      },
      dispose: () => disposeTree(root),
    };
  },
};
