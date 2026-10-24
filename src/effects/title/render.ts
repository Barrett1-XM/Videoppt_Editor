import * as THREE from 'three';
import type { EffectRenderer } from '../../engine/types';
import { seg, easeOutCubic, easeInOutCubic, disposeTree } from '../../engine/kit';

/** 黑场大字：粒子缓缓飘动，标题逐字升起，扫光划过，副标题淡入 */
export const render: EffectRenderer = {
  type: 'title',
  create(ctx, props) {
    const root = new THREE.Group();
    const { style } = ctx;
    const bg = style.backdrop(7, 1);
    root.add(bg.object);

    const glow = style.glow(ctx.accent, 9);
    glow.mesh.position.set(0, 0, -2);
    glow.mesh.scale.set(1.6, 0.6, 1);
    root.add(glow.mesh);

    const title = style.heading(String(props.title), 1.05);
    const maxW = 9.6;
    const fit = Math.min(1, maxW / title.width);
    title.group.scale.setScalar(fit);
    const titleEl = ctx.element('title', { x: style.alignX(title.width * fit), y: 0.35 });
    titleEl.add(title.group);
    root.add(titleEl);

    const sub = style.text(String(props.subtitle), 0.3, { role: 'muted', spacing: 0.25 });
    const subFit = Math.min(1, maxW / sub.width);
    sub.group.scale.setScalar(subFit);
    const subEl = ctx.element('subtitle', { x: style.alignX(sub.width * subFit), y: -0.75 });
    subEl.add(sub.group);
    root.add(subEl);

    // 装饰线居中时从中间向两边长，靠左时从左向右长
    const lineGeo = new THREE.PlaneGeometry(1, 0.012);
    if (style.align === 'left') lineGeo.translate(0.5, 0, 0);
    const line = new THREE.Mesh(lineGeo, new THREE.MeshBasicMaterial({ color: ctx.accent, transparent: true }));
    const lineEl = ctx.element('divider', { x: style.alignX(0), y: -0.3 });
    lineEl.add(line);
    root.add(lineEl);

    return {
      root,
      update(t) {
        const cam = ctx.camera;
        cam.position.set(0, 0, 11 - 1.6 * (1 - Math.exp(-t / 3)));
        cam.lookAt(0, 0, 0);

        bg.update(t, easeOutCubic(seg(t, 0, 1.5)));
        glow.mat.opacity = 0.18 * easeInOutCubic(seg(t, 0.8, 2)) + 0.03 * Math.sin(t * 1.3);

        const tt = ctx.entranceTime('title', t);
        title.revealRise(tt, 0.4, 0.07, 0.9);
        const sw = seg(tt, 1.7, 1.4);
        title.sweep(-7 + 14 * easeInOutCubic(sw), sw > 0 && sw < 1 ? 0.9 : 0);

        const lk = easeOutCubic(seg(ctx.entranceTime('divider', t), 1.3, 1.0));
        line.scale.x = Math.max(0.0001, lk * Math.min(title.width * fit * 0.6, 5));
        (line.material as THREE.MeshBasicMaterial).opacity = lk;

        const sk = easeOutCubic(seg(ctx.entranceTime('subtitle', t), 1.9, 1.2));
        sub.setOpacity(sk);
        sub.group.position.y = -(1 - sk) * 0.15;
      },
      dispose: () => disposeTree(root),
    };
  },
};
