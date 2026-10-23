import * as THREE from 'three';
import type { EffectRenderer } from '../../engine/types';
import {
  TextLine, makeGlow, seg, lerp, easeOutCubic, easeInOutCubic, easeOutBack, disposeTree,
  canvasTexture, makeTextMaterial, cssColor, FONT_STACK, excludeFromBounds,
} from '../../engine/kit';
import { formatNumber } from '../number/format';

/** 一块每帧可重画的小文字贴图（用于柱子上方滚动的数值） */
function liveLabel(color: string, size: number, sample: string) {
  const px = 140;
  const c = document.createElement('canvas');
  const g = c.getContext('2d')!;
  const font = `800 ${px}px ${FONT_STACK}`;
  g.font = font;
  c.width = Math.ceil(g.measureText(sample).width * 1.3 + 20);
  c.height = Math.round(px * 1.3);
  const tex = canvasTexture(c);
  const mat = makeTextMaterial(tex);
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry((c.width / c.height) * size * 1.3, size * 1.3), mat);
  const draw = (s: string) => {
    g.clearRect(0, 0, c.width, c.height);
    g.font = font;
    g.fillStyle = color;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(s, c.width / 2, c.height / 2);
    tex.needsUpdate = true;
  };
  return { mesh, mat, draw };
}

/** 对比：两根 3D 柱子先后升起，新一代发光，最后弹出倍数 */
export const render: EffectRenderer = {
  type: 'compare',
  create(ctx, props) {
    const root = new THREE.Group();
    const lv = Math.max(0, Number(props.leftValue) || 0);
    const rv = Math.max(0, Number(props.rightValue) || 0);
    const unit = String(props.unit ?? '');
    const maxV = Math.max(lv, rv, 1e-6);
    const maxH = 2.6, gap = 1.5, bw = 1.15;
    const dec = Number.isInteger(lv) && Number.isInteger(rv) ? 0 : 1;

    root.add(new THREE.AmbientLight(0xffffff, 0.25));
    const key = new THREE.DirectionalLight(0xffffff, 2.2);
    key.position.set(-4, 6, 5);
    root.add(key);
    const rim = new THREE.DirectionalLight(0xffffff, 0.8);
    rim.position.set(6, 2, -2);
    root.add(rim);

    // 整个对比图（柱子、数值、名称、倍数、光晕、地面）是一个元素，锚点在柱子区域的中心。
    // 下面的坐标都相对锚点：base 是柱子底部的高度
    const chartY = -0.3;
    const base = -1.6 - chartY;
    const chartEl = ctx.element('chart', { y: chartY });
    root.add(chartEl);

    const glow = makeGlow(ctx.accent, 7);
    glow.mesh.position.set(gap, -chartY, -1.5);
    chartEl.add(excludeFromBounds(glow.mesh));

    const floor = makeGlow(ctx.accent.clone().lerp(new THREE.Color(1, 1, 1), 0.6), 9);
    floor.mat.opacity = 0.12;
    floor.mesh.rotation.x = -Math.PI / 2;
    floor.mesh.position.y = base;
    chartEl.add(excludeFromBounds(floor.mesh));

    const mkBar = (x: number, mat: THREE.Material) => {
      const geo = new THREE.BoxGeometry(bw, 1, bw * 0.6);
      geo.translate(0, 0.5, 0); // 底部在原点，向上生长
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, base, 0);
      chartEl.add(m);
      return m;
    };
    const leftMat = new THREE.MeshStandardMaterial({ color: 0x8a8f9a, roughness: 0.55, metalness: 0.2, transparent: true });
    const rightMat = new THREE.MeshStandardMaterial({
      color: ctx.accent, emissive: ctx.accent, emissiveIntensity: 0.3, roughness: 0.35, metalness: 0.2, transparent: true,
    });
    const left = mkBar(-gap, leftMat);
    const right = mkBar(gap, rightMat);

    const lh = (lv / maxV) * maxH, rh = (rv / maxV) * maxH;
    const lLab = liveLabel('#c3c7d1', 0.42, formatNumber(maxV, dec) + unit);
    const rLab = liveLabel('#ffffff', 0.42, formatNumber(maxV, dec) + unit);
    chartEl.add(lLab.mesh, rLab.mesh);

    const mkName = (s: string, x: number, color: string) => {
      const l = new TextLine(s, { size: 0.26, weight: 500, color, spacing: 0.08 });
      l.group.scale.setScalar(Math.min(1, 2.6 / l.width));
      l.group.position.set(x, base - 0.35, 0.4);
      chartEl.add(l.group);
      return l;
    };
    const lName = mkName(String(props.leftLabel), -gap, '#a7abb5');
    const rName = mkName(String(props.rightLabel), gap, cssColor(ctx.accent.clone().lerp(new THREE.Color(1, 1, 1), 0.4)));

    const title = new TextLine(String(props.title), { size: 0.5, weight: 700, gradient: ['#ffffff', '#c9ccd6'], spacing: 0.06 });
    title.group.scale.setScalar(Math.min(1, 9 / title.width));
    const titleEl = ctx.element('title', { y: 2.25 });
    titleEl.add(title.group);
    root.add(titleEl);

    const ratioText = lv > 0 && rv > lv ? `${formatNumber(rv / lv, rv / lv >= 10 ? 0 : 1)}×` : '';
    const ratio = ratioText ? new TextLine(ratioText, { size: 0.9, weight: 800, color: cssColor(ctx.accent) }) : null;
    if (ratio) {
      ratio.group.position.set(gap + bw / 2 + 0.35 + ratio.width / 2, base + rh * 0.6, 0.3);
      chartEl.add(ratio.group);
    }

    return {
      root,
      update(t) {
        const o = easeInOutCubic(seg(t, 0, 4));
        const cam = ctx.camera;
        cam.position.set(lerp(-3.5, 0.3, o) + Math.sin(t * 0.3) * 0.15 * o, lerp(2.4, 0.5, o), lerp(12.5, 10.5, o));
        cam.lookAt(0, -0.1, 0);

        // 柱子升起、数值滚动是对比图的内容，始终播放；换入场动画只换整体出场方式
        title.revealRise(ctx.entranceTime('title', t), 0.2, 0.05, 0.8, 0.25);
        const lk = easeOutCubic(seg(t, 0.8, 1.4));
        const rk = easeOutCubic(seg(t, 1.4, 1.8));
        left.scale.y = Math.max(0.001, lh * lk);
        right.scale.y = Math.max(0.001, rh * rk);
        leftMat.opacity = Math.min(1, lk * 3);
        rightMat.opacity = Math.min(1, rk * 3);
        rightMat.emissiveIntensity = 0.2 + 0.2 * easeOutCubic(seg(t, 3, 1)) + 0.05 * Math.sin(t * 2);

        lLab.draw(formatNumber(lv * lk, dec) + unit);
        rLab.draw(formatNumber(rv * rk, dec) + unit);
        lLab.mesh.position.set(-gap, base + lh * lk + 0.4, 0.3);
        rLab.mesh.position.set(gap, base + rh * rk + 0.4, 0.3);
        lLab.mat.uniforms.opacity.value = Math.min(1, lk * 4);
        rLab.mat.uniforms.opacity.value = Math.min(1, rk * 4);

        lName.setOpacity(easeOutCubic(seg(t, 0.6, 0.8)));
        rName.setOpacity(easeOutCubic(seg(t, 1.2, 0.8)));
        glow.mat.opacity = 0.3 * rk;

        if (ratio) {
          const pk = seg(t, 3.2, 0.7);
          const s = pk > 0 ? easeOutBack(pk) : 0;
          ratio.group.scale.setScalar(Math.max(0.001, s));
          ratio.setOpacity(Math.min(1, pk * 2));
        }
      },
      dispose: () => disposeTree(root),
    };
  },
};
