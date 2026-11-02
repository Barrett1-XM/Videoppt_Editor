import * as THREE from 'three';
import type { EffectRenderer } from '../../engine/types';
import { seg, lerp, easeOutCubic, easeInOutCubic, disposeTree, SAFE, SAFE_W, bleedSize, shadeOverlay, settleCamera } from '../../engine/kit';

const WHITE: [string, string] = ['#ffffff', '#e8eaf0'];

/**
 * 全屏大图：照片铺满画面，镜头缓缓推近（Ken Burns）。版式：
 * - caption 底部字幕：底部暗色渐变，白色标题压在左下，说明在标题下面
 * - center 居中大字：整张图压暗，一句大字居中
 * - frame 留白画框：图片放进一个大画框，下方左边是标题，右边是说明，背景跟随风格
 */
export const render: EffectRenderer = {
  type: 'photo',
  create(ctx, props) {
    const root = new THREE.Group();
    const { style, variant } = ctx;
    const framed = variant === 'frame';
    const center = variant === 'center';

    const bg = framed ? style.backdrop(46, 0.3) : null;
    if (bg) root.add(bg.object);

    // ---- 照片：铺满（留出推镜头的余量）或放进画框 ----
    const frameW = SAFE_W, frameH = 4.45, frameY = SAFE.top - frameH / 2;
    const z = framed ? 0 : -1.5;
    const size = framed ? { w: frameW, h: frameH } : bleedSize(z, ctx.aspect);
    const photo = style.imagePanel(ctx.images.image, size.w, size.h, {
      radius: framed ? 0.14 : 0, border: framed, hint: '在右侧上传照片',
      ...(framed ? {} : { dark: true, hintSize: 0.6, hintAt: center ? [0.5, 0.21] as [number, number] : [0.74, 0.34] as [number, number] }),
    });
    photo.mesh.position.set(0, framed ? frameY : 0, z);
    root.add(photo.mesh);

    const shade = framed ? null : shadeOverlay(size.w, size.h, center ? 'full' : 'bottom', center ? 0.55 : 0.85);
    if (shade) { shade.mesh.position.z = z + 0.01; root.add(shade.mesh); }

    // ---- 标题、说明 ----
    const onPhoto = !framed;
    const title = style.headingBlock(String(props.title), center ? 0.92 : framed ? 0.46 : 0.72, center ? 9.6 : framed ? 6.2 : 8.4, {
      maxLines: center ? 2 : framed ? 1 : 2,
      align: center ? 'center' : 'left',
      ...(onPhoto ? { gradient: WHITE } : {}),
    });
    const caption = style.textBlock(String(props.caption), center ? 0.26 : 0.24, framed ? 3.4 : 8.4, {
      maxLines: 1, spacing: center ? 0.2 : 0.06,
      align: center ? 'center' : framed ? 'right' : 'left',
      ...(onPhoto ? { color: 'rgba(255,255,255,0.78)' } : { role: 'muted' }),
    });

    const belowY = (SAFE.bottom + frameY - frameH / 2) / 2; // 画框下沿到安全区下沿的中间
    const titleAt = center ? { x: 0, y: 0.3 }
      : framed ? { x: SAFE.left + title.width / 2, y: belowY }
        : { x: SAFE.left + title.width / 2, y: SAFE.bottom + 0.75 + title.height / 2 };
    const captionAt = center ? { x: 0, y: 0.3 - title.height / 2 - 0.55 }
      : framed ? { x: SAFE.right - caption.width / 2, y: belowY }
        : { x: SAFE.left + caption.width / 2, y: SAFE.bottom + 0.2 + caption.height / 2 };
    const titleEl = ctx.element('title', titleAt);
    titleEl.add(title.group);
    root.add(titleEl);
    const captionEl = ctx.element('caption', captionAt);
    captionEl.add(caption.group);
    root.add(captionEl);
    // 底部字幕：标题上方一道短线；居中：说明两侧细线
    const dash = variant === 'caption' ? new THREE.Mesh(new THREE.PlaneGeometry(1, 0.05).translate(0.5, 0, 0), new THREE.MeshBasicMaterial({ color: ctx.accent, transparent: true, depthWrite: false })) : null;
    if (dash) { dash.position.set(-title.width / 2, title.height / 2 + 0.3, 0); titleEl.add(dash); }

    return {
      root,
      update(t) {
        if (framed) settleCamera(ctx.camera, t, [0, -0.3, 10.8], 5);
        else { ctx.camera.position.set(0, 0, 10); ctx.camera.lookAt(0, 0, 0); }
        bg?.update(t, 0.3 * easeOutCubic(seg(t, 0, 1)));

        const k = easeOutCubic(seg(t, 0, 1.6));
        photo.mat.opacity = k;
        if (shade) shade.mat.opacity = k;
        // 缓慢推近 + 轻微平移；画框版式只轻轻放大画框，避免出安全区
        const kb = seg(t, 0, 12);
        if (framed) {
          photo.mesh.scale.setScalar(lerp(0.985, 1, easeOutCubic(kb)));
        } else {
          photo.mesh.scale.setScalar(lerp(1, 1.08, kb));
          photo.mesh.position.x = lerp(-0.12, 0.12, kb);
        }

        const tt = ctx.entranceTime('title', t);
        title.revealRise(tt, 1.0, center ? 0.07 : 0.05, 0.9, center ? 0.35 : 0.25);
        if (dash) {
          const dk = easeInOutCubic(seg(tt, 0.8, 0.9));
          dash.scale.x = Math.max(0.001, dk * 1.1);
          (dash.material as THREE.MeshBasicMaterial).opacity = dk;
        }
        const ck = easeOutCubic(seg(ctx.entranceTime('caption', t), 1.8, 1));
        caption.setOpacity(ck);
        caption.group.position.y = -(1 - ck) * 0.1;
      },
      dispose: () => disposeTree(root),
    };
  },
};
