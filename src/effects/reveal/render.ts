import * as THREE from 'three';
import type { EffectRenderer } from '../../engine/types';
import type { LookStyle } from '../../engine/look';
import {
  seg, lerp, easeOutCubic, easeInOutCubic, disposeTree, canvasTexture, roundRect, cssColor, excludeFromBounds,
} from '../../engine/kit';

/** 把图片（或占位图）画成圆角卡片，同时生成一张渐隐的倒影 */
function cardCanvases(img: HTMLImageElement | undefined, style: LookStyle) {
  const accent = style.accent;
  const dark = style.tone === 'dark';
  const W = img ? Math.min(1600, img.naturalWidth) : 1600;
  const H = img ? Math.round(W * (img.naturalHeight / img.naturalWidth)) : 1000;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d')!;
  const r = Math.min(W, H) * 0.04;
  roundRect(ctx, 0, 0, W, H, r);
  ctx.save();
  ctx.clip();
  if (img) ctx.drawImage(img, 0, 0, W, H);
  else {
    const g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, dark ? '#1b1d24' : '#ffffff');
    g.addColorStop(1, cssColor(dark ? accent.clone().multiplyScalar(0.55) : accent.clone().lerp(new THREE.Color(1, 1, 1), 0.7)));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = dark ? 'rgba(255,255,255,0.85)' : style.textColor('muted');
    ctx.font = style.font('body', H * 0.09, 600);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('在右侧上传产品图', W / 2, H / 2);
  }
  ctx.restore();
  ctx.strokeStyle = dark ? 'rgba(255,255,255,0.18)' : 'rgba(0,0,0,0.08)';
  ctx.lineWidth = 4;
  roundRect(ctx, 2, 2, W - 4, H - 4, r);
  ctx.stroke();

  const rc = document.createElement('canvas');
  rc.width = W; rc.height = H;
  const rctx = rc.getContext('2d')!;
  rctx.translate(0, H);
  rctx.scale(1, -1);
  rctx.drawImage(c, 0, 0);
  rctx.setTransform(1, 0, 0, 1, 0, 0);
  rctx.globalCompositeOperation = 'destination-in';
  const fade = rctx.createLinearGradient(0, 0, 0, H * 0.6);
  fade.addColorStop(0, 'rgba(0,0,0,0.35)');
  fade.addColorStop(1, 'rgba(0,0,0,0)');
  rctx.fillStyle = fade;
  rctx.fillRect(0, 0, W, H);
  return { c, rc, aspect: W / H };
}

/** 产品亮相：图片卡片从深处旋转飞入，镜头环绕，背后亮起光晕 */
export const render: EffectRenderer = {
  type: 'reveal',
  create(ctx, props) {
    const root = new THREE.Group();
    const { style } = ctx;
    const { c, rc, aspect } = cardCanvases(ctx.images.image, style);
    let w = 5.0, h = w / aspect;
    if (h > 2.7) { h = 2.7; w = h * aspect; }

    const bg = style.backdrop(21, 0.6);
    root.add(bg.object);

    const glow = style.glow(ctx.accent, 10);
    glow.mesh.position.set(0, 0.2, -2.5);
    root.add(glow.mesh);

    // 产品图：锚点在卡片中心，飞入动画作用在里面的 pivot 上，倒影跟着走但不算进选择框
    const cardY = 0.15;
    const productEl = ctx.element('product', { y: cardY });
    root.add(productEl);
    const pivot = new THREE.Group();
    productEl.add(pivot);
    const cardMat = new THREE.MeshBasicMaterial({ map: canvasTexture(c), transparent: true, side: THREE.DoubleSide });
    const card = new THREE.Mesh(new THREE.PlaneGeometry(w, h), cardMat);
    pivot.add(card);
    const reflMat = new THREE.MeshBasicMaterial({ map: canvasTexture(rc), transparent: true, depthWrite: false });
    const refl = excludeFromBounds(new THREE.Mesh(new THREE.PlaneGeometry(w, h), reflMat));
    refl.position.y = -h - 0.06;
    pivot.add(refl);

    const title = style.heading(String(props.title), 0.5);
    title.group.scale.setScalar(Math.min(1, 9 / title.width));
    const titleEl = ctx.element('title', { y: cardY + h / 2 + 0.55 });
    titleEl.add(title.group);
    root.add(titleEl);
    const sub = style.text(String(props.subtitle), 0.24, { role: 'muted', spacing: 0.15 });
    sub.group.scale.setScalar(Math.min(1, 9 / sub.width));
    const subEl = ctx.element('subtitle', { y: cardY - h / 2 - 0.5, z: 0.3 });
    subEl.add(sub.group);
    root.add(subEl);

    return {
      root,
      update(t) {
        const tp = ctx.entranceTime('product', t);
        const k = easeOutCubic(seg(tp, 0.2, 2.2));
        const orbit = easeInOutCubic(seg(t, 0, 4.5));
        const cam = ctx.camera;
        const ang = lerp(0.55, 0, orbit) + Math.sin(t * 0.25) * 0.03 * orbit;
        const dist = lerp(13, 10.2, orbit);
        cam.position.set(Math.sin(ang) * dist, lerp(1.2, 0.25, orbit), Math.cos(ang) * dist);
        cam.lookAt(0, 0, 0);

        bg.update(t, 0.6 * easeOutCubic(seg(t, 0, 1.2)));

        pivot.position.z = lerp(-9, 0, k);
        pivot.rotation.y = lerp(-1.1, 0, k);
        pivot.position.y = Math.sin(t * 0.9) * 0.04 * k;
        cardMat.opacity = easeOutCubic(seg(tp, 0.2, 0.9));
        reflMat.opacity = cardMat.opacity;

        glow.mat.opacity = 0.35 * easeInOutCubic(seg(t, 1.2, 1.8)) * (0.9 + 0.1 * Math.sin(t * 1.7));
        glow.mesh.scale.set(lerp(0.6, 1.3, easeOutCubic(seg(t, 1.2, 2))), 0.7, 1);

        const tt = ctx.entranceTime('title', t);
        title.revealRise(tt, 2.0, 0.05, 0.8, 0.25);
        const sw = seg(tt, 3.0, 1.2);
        title.sweep(-6 + 12 * sw, sw > 0 && sw < 1 ? 0.8 : 0);
        sub.setOpacity(easeOutCubic(seg(ctx.entranceTime('subtitle', t), 2.8, 1.0)));
      },
      dispose: () => disposeTree(root),
    };
  },
};
