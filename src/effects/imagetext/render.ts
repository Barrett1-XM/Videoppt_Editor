import * as THREE from 'three';
import type { EffectRenderer } from '../../engine/types';
import { seg, lerp, easeOutCubic, easeInOutCubic, disposeTree, SAFE, settleCamera, bleedSize } from '../../engine/kit';

/**
 * 图文分栏：一张图配一段话。版式：
 * - left 左图右文：图片占左侧大半，右侧是小标签、标题和正文
 * - right 右图左文：左右对调
 * - overlay 大图压字卡：图片铺满画面缓慢推近，左下角一张字卡
 */
export const render: EffectRenderer = {
  type: 'imagetext',
  create(ctx, props) {
    const root = new THREE.Group();
    const { style, variant } = ctx;
    const overlay = variant === 'overlay';
    const side = variant === 'right' ? 1 : -1; // 图片在哪一边

    const bg = overlay ? null : style.backdrop(88, 0.4);
    if (bg) root.add(bg.object);

    // ---- 图片 ----
    const imgW = 5.1, imgH = 4.5;
    const imgX = side * (SAFE.right - imgW / 2);
    let photo: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial };
    const imageEl = ctx.element('image', overlay ? { x: 0, y: 0 } : { x: imgX, y: 0 });
    if (overlay) {
      const z = -1.5, size = bleedSize(z, ctx.aspect);
      photo = style.imagePanel(ctx.images.image, size.w, size.h, { radius: 0, border: false, hint: '在右侧上传图片', hintAt: [0.72, 0.4], hintSize: 0.6, dark: true });
      photo.mesh.position.z = z;
    } else {
      photo = style.imagePanel(ctx.images.image, imgW, imgH, { radius: 0.2 });
    }
    imageEl.add(photo.mesh);
    root.add(imageEl);
    // 分栏版式：图片背后一块错位的主题色块，增加层次
    const block = overlay ? null : style.accentPlane(imgW * 0.55, imgH * 0.55, { opacity: style.additive ? 0.35 : 0.9 });
    if (block) {
      block.mesh.position.set(side * (imgW / 2 - imgW * 0.55 / 2 + 0.3), -imgH / 2 + imgH * 0.55 / 2 - 0.3, -0.1);
      imageEl.add(block.mesh);
    }

    // ---- 文字列 ----
    const colW = overlay ? 4.0 : SAFE.right - SAFE.left - imgW - 0.7;
    const colX = overlay ? SAFE.left + 0.45 : side < 0 ? SAFE.right - colW : SAFE.left;
    const tagText = String(props.tag ?? '').trim();
    const tag = tagText ? style.textBlock(tagText, 0.22, overlay ? colW : colW - 0.6, { maxLines: 1, align: 'left', weight: 700, spacing: 0.2, color: style.textColor('accent') }) : null;
    const title = style.headingBlock(String(props.title), overlay ? 0.5 : 0.56, colW, { maxLines: 2, align: 'left' });
    const body = style.paragraph(String(props.body), 0.22, colW, { maxLines: overlay ? 4 : 6, lineHeight: 1.65 });

    const tagH = tag ? tag.height + 0.28 : 0;
    const titleH = tagH + title.height;
    const gap = 0.36;
    const stack = titleH + gap + body.height;
    const pad = 0.45;
    // 字卡版式：卡片贴左下；分栏版式：文字整体在画面中间偏上一点
    const top = overlay ? SAFE.bottom + 0.15 + stack + pad : stack / 2 + 0.1;

    const card = overlay ? style.card(colW + pad * 2, stack + pad * 2, () => {}, { radius: 0.18, bar: 'left' }) : null;
    if (card) {
      card.mesh.position.set(colX - pad + (colW + pad * 2) / 2, top + pad - (stack + pad * 2) / 2, -0.02);
      root.add(card.mesh);
    }

    const titleEl = ctx.element('title', { x: colX + colW / 2, y: top - titleH / 2 });
    if (tag) { tag.group.position.set(-colW / 2 + tag.width / 2, titleH / 2 - tag.height / 2, 0); titleEl.add(tag.group); }
    title.group.position.set(-colW / 2 + title.width / 2, -titleH / 2 + title.height / 2, 0);
    titleEl.add(title.group);
    root.add(titleEl);
    // 分栏版式：标签前一道主题色短线
    const dash = !overlay && tag ? style.accentPlane(0.4, 0.035) : null;
    if (dash && tag) {
      dash.mesh.geometry.translate(0.2, 0, 0);
      dash.mesh.position.set(-colW / 2, titleH / 2 - tag.height / 2, 0);
      tag.group.position.x += 0.55;
      titleEl.add(dash.mesh);
    }

    const bodyEl = ctx.element('body', { x: colX + body.width / 2, y: top - titleH - gap - body.height / 2 });
    bodyEl.add(body.mesh);
    root.add(bodyEl);

    const from: [number, number, number] = overlay ? [0, 0, 10] : [side * -1.2, 0.3, 11.2];

    return {
      root,
      update(t) {
        if (overlay) {
          ctx.camera.position.set(0, 0, 10);
          ctx.camera.lookAt(0, 0, 0);
        } else settleCamera(ctx.camera, t, from, 4.5);
        bg?.update(t, 0.4 * easeOutCubic(seg(t, 0, 1.2)));

        const ti = ctx.entranceTime('image', t);
        const ik = easeOutCubic(seg(ti, 0.2, 1.4));
        photo.mat.opacity = ik;
        if (overlay) {
          photo.mesh.scale.setScalar(lerp(1, 1.07, seg(t, 0, 10)));
          photo.mesh.position.x = lerp(0.15, -0.15, seg(t, 0, 10));
        } else {
          photo.mesh.position.x = lerp(side * 0.8, 0, ik);
          photo.mesh.scale.setScalar(lerp(1.03, 1, easeOutCubic(seg(ti, 0.2, 4))));
        }
        if (block) {
          const bk = easeInOutCubic(seg(ti, 0.6, 1.1));
          block.mat.opacity = bk * (style.additive ? 0.35 : 0.9);
          block.mesh.scale.setScalar(Math.max(0.001, lerp(0.6, 1, bk)));
        }

        const tt = ctx.entranceTime('title', t);
        if (card) {
          const ck = easeOutCubic(seg(tt, 0.5, 1));
          card.mat.opacity = ck;
          card.mesh.position.x = colX - pad + (colW + pad * 2) / 2 + lerp(-0.6, 0, ck);
        }
        if (tag) { const k = easeOutCubic(seg(tt, 0.7, 0.8)); tag.setOpacity(k); }
        if (dash) dash.mesh.scale.x = Math.max(0.001, easeInOutCubic(seg(tt, 0.6, 0.8)));
        title.revealRise(tt, 0.85, 0.045, 0.8, 0.22);

        const bk = easeOutCubic(seg(ctx.entranceTime('body', t), 1.5, 1));
        body.mat.opacity = bk;
        body.mesh.position.y = -(1 - bk) * 0.15;
      },
      dispose: () => disposeTree(root),
    };
  },
};
