import * as THREE from 'three';
import type { EffectRenderer } from '../../engine/types';
import type { LookStyle } from '../../engine/look';
import {
  seg, lerp, easeOutCubic, easeOutBack, easeInOutCubic, disposeTree, canvasTexture, cssColor, excludeFromBounds,
} from '../../engine/kit';

/** 圆形头像贴图：有照片时居中裁成圆形，没有时用姓名首字做占位 */
function portraitCanvas(img: HTMLImageElement | undefined, name: string, style: LookStyle) {
  const accent = style.accent;
  const dark = style.tone === 'dark';
  const S = 512;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d')!;
  g.beginPath();
  g.arc(S / 2, S / 2, S / 2 - 4, 0, Math.PI * 2);
  g.clip();
  if (img) {
    const k = Math.max(S / img.naturalWidth, S / img.naturalHeight);
    const w = img.naturalWidth * k, h = img.naturalHeight * k;
    g.drawImage(img, (S - w) / 2, (S - h) / 2, w, h);
  } else {
    const bg = g.createLinearGradient(0, 0, S, S);
    bg.addColorStop(0, dark ? '#22252e' : '#ffffff');
    bg.addColorStop(1, cssColor(dark ? accent.clone().multiplyScalar(0.5) : accent.clone().lerp(new THREE.Color(1, 1, 1), 0.55)));
    g.fillStyle = bg;
    g.fillRect(0, 0, S, S);
    g.fillStyle = dark ? 'rgba(255,255,255,0.9)' : style.def.text.heading[0];
    g.font = style.font('heading', S * 0.4, 700);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(Array.from(name || '?')[0], S / 2, S / 2 + S * 0.02);
  }
  return c;
}

/** 团队：三位成员的头像依次升起，光环描边，姓名和职位淡入 */
export const render: EffectRenderer = {
  type: 'team',
  create(ctx, props) {
    const root = new THREE.Group();
    const { style } = ctx;
    const bg = style.backdrop(71, 0.45);
    root.add(bg.object);

    const title = style.heading(String(props.title), 0.5);
    const titleFit = Math.min(1, 9 / title.width);
    title.group.scale.setScalar(titleFit);
    const titleEl = ctx.element('title', { x: style.alignX(title.width * titleFit), y: 2.3 });
    titleEl.add(title.group);
    root.add(titleEl);

    // 每位成员是一个元素：头像、光环、姓名、职位，锚点在头像中心
    const R = 1.1, spacing = 3.5, memberY = -0.05;
    const members = [0, 1, 2].map((i) => {
      const n = i + 1;
      const name = String(props['name' + n] ?? '');
      const el = ctx.element('member' + n, { x: (i - 1) * spacing, y: memberY });
      root.add(el);

      const glow = style.glow(ctx.accent, R * 4);
      glow.mesh.position.z = -0.2;
      el.add(excludeFromBounds(glow.mesh));

      const photoMat = new THREE.MeshBasicMaterial({ map: canvasTexture(portraitCanvas(ctx.images['photo' + n], name, style)), transparent: true });
      const photo = new THREE.Mesh(new THREE.CircleGeometry(R, 64), photoMat);
      el.add(photo);

      // 光环：环形几何体，用 drawRange 做"描边"动画（三角形按角度顺序排列）
      const ringGeo = new THREE.RingGeometry(R + 0.06, R + 0.11, 96, 1, Math.PI / 2, Math.PI * 2);
      const ringMat = new THREE.MeshBasicMaterial({ color: ctx.accent, transparent: true });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      el.add(ring);

      const nameLine = style.text(name, 0.42, { display: true, weight: 700, role: 'ink' });
      nameLine.group.scale.setScalar(Math.min(1, 3 / nameLine.width));
      nameLine.group.position.y = -R - 0.55;
      el.add(nameLine.group);
      const roleLine = style.text(String(props['role' + n] ?? ''), 0.27, { role: 'muted', weight: 500, spacing: 0.05 });
      roleLine.group.scale.setScalar(Math.min(1, 3 / roleLine.width));
      roleLine.group.position.y = -R - 1.1;
      el.add(roleLine.group);
      return { photo, photoMat, ring, ringGeo, ringMat, glow, nameLine, roleLine };
    });

    return {
      root,
      update(t) {
        const o = easeInOutCubic(seg(t, 0, 4.5));
        const cam = ctx.camera;
        cam.position.set(lerp(-1.2, 0, o), lerp(-0.8, 0, o), lerp(12, 10.4, o));
        cam.lookAt(0, -0.1, 0);
        bg.update(t, 0.45 * easeOutCubic(seg(t, 0, 1)));

        title.revealRise(ctx.entranceTime('title', t), 0.2, 0.05, 0.8, 0.25);
        members.forEach((m, i) => {
          const te = ctx.entranceTime('member' + (i + 1), t);
          const start = 0.7 + i * 0.3;
          const k = seg(te, start, 0.9);
          const s = k > 0 ? easeOutBack(k) : 0;
          m.photo.scale.setScalar(Math.max(0.001, s));
          m.photo.position.y = lerp(-0.6, 0, easeOutCubic(k));
          m.photoMat.opacity = Math.min(1, k * 2);
          const ringK = easeInOutCubic(seg(te, start + 0.3, 1));
          m.ringGeo.setDrawRange(0, Math.round(ringK * 96) * 6);
          m.ringMat.opacity = 0.9;
          m.glow.mat.opacity = 0.18 * ringK + 0.04 * Math.sin(t * 1.5 + i);
          m.nameLine.revealRise(te, start + 0.6, 0.04, 0.7, 0.2);
          m.roleLine.setOpacity(easeOutCubic(seg(te, start + 1, 0.8)));
        });
      },
      dispose: () => disposeTree(root),
    };
  },
};
