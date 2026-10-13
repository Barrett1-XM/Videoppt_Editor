import * as THREE from 'three';
import type { EffectRenderer } from '../../engine/types';
import {
  TextLine, makeParticles, seg, lerp, easeOutCubic, easeInOutCubic, disposeTree,
  canvasTexture, roundRect, wrapText, cssColor, FONT_STACK,
} from '../../engine/kit';

/** 一张玻璃质感的卡片，序号 + 标题 + 描述都画在贴图里 */
function cardCanvas(index: number, head: string, desc: string, accent: THREE.Color) {
  const W = 720, H = 820;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d')!;
  roundRect(g, 4, 4, W - 8, H - 8, 48);
  const bg = g.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, 'rgba(255,255,255,0.055)');
  bg.addColorStop(1, 'rgba(255,255,255,0.015)');
  g.fillStyle = bg;
  g.fill();
  const border = g.createLinearGradient(0, 0, W, H);
  border.addColorStop(0, cssColor(accent));
  border.addColorStop(0.5, 'rgba(255,255,255,0.15)');
  border.addColorStop(1, 'rgba(255,255,255,0.05)');
  g.strokeStyle = border;
  g.lineWidth = 4;
  g.stroke();

  g.fillStyle = cssColor(accent);
  g.font = `800 120px ${FONT_STACK}`;
  g.textBaseline = 'top';
  g.fillText(String(index + 1).padStart(2, '0'), 64, 70);

  g.fillStyle = '#ffffff';
  g.font = `700 76px ${FONT_STACK}`;
  const heads = wrapText(g, head, W - 128).slice(0, 2);
  heads.forEach((l, i) => g.fillText(l, 64, 270 + i * 92));

  g.fillStyle = 'rgba(200,205,215,0.85)';
  g.font = `400 48px ${FONT_STACK}`;
  const top = 270 + heads.length * 92 + 36;
  wrapText(g, desc, W - 128).slice(0, 6).forEach((l, i) => g.fillText(l, 64, top + i * 68));
  return c;
}

/** 要点三连：三张玻璃卡片依次从纵深飞入并翻转摆正 */
export const render: EffectRenderer = {
  type: 'bullets',
  create(ctx, props) {
    const root = new THREE.Group();
    const { points, mat: pMat } = makeParticles(250, 55, ctx.accent, 14, 0.04);
    root.add(points);

    const title = new TextLine(String(props.title), { size: 0.5, weight: 700, gradient: ['#ffffff', '#c9ccd6'], spacing: 0.06 });
    title.group.scale.setScalar(Math.min(1, 9 / title.width));
    title.group.position.y = 2.3;
    root.add(title.group);

    const cw = 2.6, ch = cw * (820 / 720), gap = 0.35;
    const cards = [0, 1, 2].map((i) => {
      const tex = canvasTexture(cardCanvas(i, String(props['h' + (i + 1)] ?? ''), String(props['d' + (i + 1)] ?? ''), ctx.accent));
      const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide });
      const m = new THREE.Mesh(new THREE.PlaneGeometry(cw, ch), mat);
      root.add(m);
      return { m, mat, x: (i - 1) * (cw + gap) };
    });

    return {
      root,
      update(t) {
        const o = easeInOutCubic(seg(t, 0, 4));
        const cam = ctx.camera;
        cam.position.set(lerp(1.5, 0, o), lerp(-0.6, 0, o), lerp(12, 10.6, o));
        cam.lookAt(0, -0.2, 0);
        pMat.uniforms.time.value = t;
        pMat.uniforms.opacity.value = 0.5 * easeOutCubic(seg(t, 0, 1));

        title.revealRise(t, 0.2, 0.05, 0.8, 0.25);
        cards.forEach(({ m, mat, x }, i) => {
          const k = easeOutCubic(seg(t, 0.7 + i * 0.35, 1.3));
          m.position.set(lerp(x * 1.6, x, k), -0.35 + Math.sin(t * 0.8 + i * 1.7) * 0.04 * k, lerp(-8, 0, k));
          m.rotation.set(lerp(0.5, 0, k), lerp(-0.9, 0, k), 0);
          mat.opacity = easeOutCubic(seg(t, 0.7 + i * 0.35, 0.6));
        });
      },
      dispose: () => disposeTree(root),
    };
  },
};
