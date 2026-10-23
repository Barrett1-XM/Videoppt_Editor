import * as THREE from 'three';
import type { EffectRenderer } from '../../engine/types';
import { TextLine, makeParticles, makeGlow, seg, easeOutCubic, easeInOutCubic, disposeTree } from '../../engine/kit';

/** 黑场大字：粒子缓缓飘动，标题逐字升起，扫光划过，副标题淡入 */
export const render: EffectRenderer = {
  type: 'title',
  create(ctx, props) {
    const root = new THREE.Group();
    const { points, mat: pMat } = makeParticles(500, 7, ctx.accent.clone().lerp(new THREE.Color(1, 1, 1), 0.5));
    root.add(points);

    const glow = makeGlow(ctx.accent, 9);
    glow.mesh.position.set(0, 0, -2);
    glow.mesh.scale.set(1.6, 0.6, 1);
    root.add(glow.mesh);

    const title = new TextLine(String(props.title), { size: 1.05, weight: 800, gradient: ['#ffffff', '#b8bcc8'], spacing: 0.04 });
    const maxW = 9.6;
    const fit = Math.min(1, maxW / title.width);
    title.group.scale.setScalar(fit);
    const titleEl = ctx.element('title', { y: 0.35 });
    titleEl.add(title.group);
    root.add(titleEl);

    const sub = new TextLine(String(props.subtitle), { size: 0.3, weight: 400, color: '#a7abb5', spacing: 0.25 });
    sub.group.scale.setScalar(Math.min(1, maxW / sub.width));
    const subEl = ctx.element('subtitle', { y: -0.75 });
    subEl.add(sub.group);
    root.add(subEl);

    const line = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 0.012),
      new THREE.MeshBasicMaterial({ color: ctx.accent, transparent: true }),
    );
    const lineEl = ctx.element('divider', { y: -0.3 });
    lineEl.add(line);
    root.add(lineEl);

    return {
      root,
      update(t) {
        const cam = ctx.camera;
        cam.position.set(0, 0, 11 - 1.6 * (1 - Math.exp(-t / 3)));
        cam.lookAt(0, 0, 0);

        pMat.uniforms.time.value = t;
        pMat.uniforms.opacity.value = easeOutCubic(seg(t, 0, 1.5));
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
