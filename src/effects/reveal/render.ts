import * as THREE from 'three';
import type { EffectRenderer } from '../../engine/types';
import type { LookStyle } from '../../engine/look';
import {
  seg, lerp, easeOutCubic, easeInOutCubic, disposeTree, canvasTexture, roundRect, cssColor, excludeFromBounds, SAFE,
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

/**
 * 产品亮相：图片卡片从深处旋转飞入，镜头环绕，背后亮起光晕。版式：
 * - center 居中飞入：标题在上、说明在下
 * - left / right 左图右文、右图左文：产品占一侧，另一侧是两行大标题和说明
 */
export const render: EffectRenderer = {
  type: 'reveal',
  create(ctx, props) {
    const root = new THREE.Group();
    const { style, variant } = ctx;
    const side = variant === 'left' ? -1 : variant === 'right' ? 1 : 0;
    const { c, rc, aspect } = cardCanvases(ctx.images.image, style);
    const maxW = side ? 5.2 : 5.0, maxH = side ? 3.4 : 2.7;
    let w = maxW, h = w / aspect;
    if (h > maxH) { h = maxH; w = h * aspect; }

    const bg = style.backdrop(21, 0.6);
    root.add(bg.object);

    // 产品图：锚点在卡片中心，飞入动画作用在里面的 pivot 上，倒影跟着走但不算进选择框
    const cardX = side * (SAFE.right - 0.1 - w / 2);
    const cardY = side ? 0.25 : 0.15;
    const glow = style.glow(ctx.accent, 10);
    glow.mesh.position.set(cardX, cardY + 0.05, -2.5);
    root.add(glow.mesh);
    const productEl = ctx.element('product', { x: cardX, y: cardY });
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

    // 文字：居中版式标题在上、说明在下；两侧版式在另一侧竖排居中
    const textW = side ? SAFE.right - SAFE.left - w - 0.9 : 9;
    const title = style.headingBlock(String(props.title), side ? 0.56 : 0.5, textW, { maxLines: side ? 2 : 1, align: side ? 'left' : 'center' });
    const sub = side
      ? style.paragraph(String(props.subtitle), 0.22, textW, { role: 'muted', maxLines: 3 })
      : null;
    const subLine = side ? null : style.textBlock(String(props.subtitle), 0.24, 9, { role: 'muted', spacing: 0.15, maxLines: 1 });
    const textLeft = side === -1 ? cardX + w / 2 + 0.8 : SAFE.left;
    const blockH = title.height + (sub ? 0.4 + sub.height : 0);
    const titleAt = side
      ? { x: textLeft + title.width / 2, y: cardY + blockH / 2 - title.height / 2 }
      : { x: 0, y: cardY + h / 2 + 0.55 };
    const titleEl = ctx.element('title', titleAt);
    titleEl.add(title.group);
    root.add(titleEl);
    const subAt = side
      ? { x: textLeft + sub!.width / 2, y: titleAt.y - title.height / 2 - 0.4 - sub!.height / 2 }
      : { y: cardY - h / 2 - 0.5, z: 0.3 };
    const subEl = ctx.element('subtitle', subAt);
    subEl.add(sub ? sub.mesh : subLine!.group);
    root.add(subEl);
    // 两侧版式：标题上方一道主题色短线
    const bar = side ? style.accentPlane(0.7, 0.05) : null;
    if (bar) {
      bar.mesh.geometry.translate(0.35, 0, 0);
      bar.mesh.position.set(-title.width / 2, title.height / 2 + 0.32, 0);
      titleEl.add(bar.mesh);
    }

    return {
      root,
      update(t) {
        const tp = ctx.entranceTime('product', t);
        const k = easeOutCubic(seg(tp, 0.2, 2.2));
        const orbit = easeInOutCubic(seg(t, 0, 4.5));
        const cam = ctx.camera;
        const ang = lerp(side ? -side * 0.35 : 0.55, 0, orbit) + Math.sin(t * 0.25) * 0.03 * orbit;
        const dist = lerp(13, side ? 10 : 10.2, orbit);
        cam.position.set(Math.sin(ang) * dist, lerp(1.2, side ? 0.1 : 0.25, orbit), Math.cos(ang) * dist);
        cam.lookAt(0, 0, 0);

        bg.update(t, 0.6 * easeOutCubic(seg(t, 0, 1.2)));

        pivot.position.z = lerp(-9, 0, k);
        pivot.rotation.y = lerp(side ? side * 1.1 : -1.1, 0, k);
        pivot.position.y = Math.sin(t * 0.9) * 0.04 * k;
        cardMat.opacity = easeOutCubic(seg(tp, 0.2, 0.9));
        reflMat.opacity = cardMat.opacity;

        glow.mat.opacity = 0.35 * easeInOutCubic(seg(t, 1.2, 1.8)) * (0.9 + 0.1 * Math.sin(t * 1.7));
        glow.mesh.scale.set(lerp(0.6, 1.3, easeOutCubic(seg(t, 1.2, 2))), 0.7, 1);

        const tt = ctx.entranceTime('title', t);
        title.revealRise(tt, 2.0, 0.05, 0.8, 0.25);
        const sw = seg(tt, 3.0, 1.2);
        title.sweep(-6 + 12 * sw, sw > 0 && sw < 1 ? 0.8 : 0);
        if (bar) bar.mesh.scale.x = Math.max(0.001, easeInOutCubic(seg(tt, 1.8, 0.8)));
        const sk = easeOutCubic(seg(ctx.entranceTime('subtitle', t), 2.8, 1.0));
        if (sub) sub.mat.opacity = sk;
        else subLine!.setOpacity(sk);
      },
      dispose: () => disposeTree(root),
    };
  },
};
