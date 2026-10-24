import * as THREE from 'three';
import type { EffectRenderer } from '../../engine/types';
import { formatNumber } from './format';
import {
  seg, lerp, easeOutCubic, easeOutExpo, disposeTree, canvasTexture, makeTextMaterial, cssColor, excludeFromBounds,
} from '../../engine/kit';


/** 数字滚动：大数字从 0 滚到目标值，光环旋转，结论文字淡入 */
export const render: EffectRenderer = {
  type: 'number',
  create(ctx, props) {
    const root = new THREE.Group();
    const value = Number(props.value) || 0;
    const decimals = Math.max(0, Math.min(3, Math.round(Number(props.decimals) || 0)));
    const prefix = String(props.prefix ?? '');
    const unit = String(props.unit ?? '');
    const { style } = ctx;
    const accentCss = cssColor(ctx.accent);
    const [numTop, numBottom] = style.def.text.heading;

    const bg = style.backdrop(33, 0.5);
    root.add(bg.object);
    const glow = style.glow(ctx.accent, 8);
    glow.mesh.position.z = -1.5;
    root.add(glow.mesh);

    // 数字贴图：按最终数值的宽度定尺寸，每帧重画
    const px = 320, upx = 110;
    const c = document.createElement('canvas');
    const g2 = c.getContext('2d')!;
    // 大数字用标题字体，和整套风格同一种气质
    const numFont = style.font('display', px);
    const unitFont = style.font('display', upx);
    g2.font = numFont;
    const maxNum = prefix + formatNumber(value, decimals);
    const numW = g2.measureText(maxNum).width;
    g2.font = unitFont;
    const unitW = unit ? g2.measureText(unit).width + 30 : 0;
    c.width = Math.ceil(numW + unitW + 40);
    c.height = Math.round(px * 1.25);
    const tex = canvasTexture(c);
    const draw = (v: number) => {
      g2.clearRect(0, 0, c.width, c.height);
      g2.textBaseline = 'alphabetic';
      const base = c.height * 0.8;
      g2.font = numFont;
      const s = prefix + formatNumber(v, decimals);
      const sw = g2.measureText(s).width;
      const x0 = (c.width - (sw + unitW)) / 2;
      const grad = g2.createLinearGradient(0, base - px * 0.75, 0, base);
      grad.addColorStop(0, numTop);
      grad.addColorStop(1, numBottom);
      g2.fillStyle = grad;
      g2.fillText(s, x0, base);
      if (unit) {
        g2.font = unitFont;
        g2.fillStyle = accentCss;
        g2.fillText(unit, x0 + sw + 30, base);
      }
      tex.needsUpdate = true;
    };
    draw(0);
    const worldH = 2.0;
    let worldW = (c.width / c.height) * worldH;
    const fit = Math.min(1, 9.5 / worldW);
    worldW *= fit;
    const numMat = makeTextMaterial(tex);
    const sweepGain = style.def.sweep;
    const num = new THREE.Mesh(new THREE.PlaneGeometry(worldW, worldH * fit), numMat);
    const numberEl = ctx.element('number', { x: style.alignX(worldW), y: 0.25 });
    numberEl.add(num);
    root.add(numberEl);

    const rings: THREE.Mesh[] = [];
    for (let i = 0; i < 3; i++) {
      const r = 2.2 + i * 0.45;
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(r, r + 0.012 + i * 0.006, 160, 1, 0, Math.PI * (1.2 + i * 0.3)),
        new THREE.MeshBasicMaterial({ color: ctx.accent, transparent: true, blending: style.blending, side: THREE.DoubleSide, depthWrite: false }),
      );
      ring.position.set(0, 0, -0.8 - i * 0.3);
      numberEl.add(excludeFromBounds(ring)); // 光环跟着数字走，但选择框只框数字
      rings.push(ring);
    }

    const cap = style.text(String(props.caption), 0.3, { weight: 500, spacing: 0.12 });
    const capFit = Math.min(1, 9 / cap.width);
    cap.group.scale.setScalar(capFit);
    const capEl = ctx.element('caption', { x: style.alignX(cap.width * capFit), y: -1.55 });
    capEl.add(cap.group);
    root.add(capEl);

    let lastShown = NaN;
    return {
      root,
      update(t) {
        const cam = ctx.camera;
        cam.position.set(Math.sin(t * 0.2) * 0.3, 0, lerp(12, 10, easeOutCubic(seg(t, 0, 3))));
        cam.lookAt(0, 0, 0);
        bg.update(t, 0.6 * easeOutCubic(seg(t, 0, 1)));

        const k = easeOutExpo(seg(t, 0.3, 2.2));
        const v = value * k;
        const shown = Number(v.toFixed(decimals));
        if (shown !== lastShown) { draw(shown); lastShown = shown; }
        // 数字滚动是内容本身，始终播放；淡入、放大、扫光、光环属于入场，可被替换
        const tn = ctx.entranceTime('number', t);
        const a = easeOutCubic(seg(tn, 0.2, 0.6));
        numMat.uniforms.opacity.value = a;
        const s = lerp(0.85, 1, easeOutCubic(seg(tn, 0.2, 2.4)));
        num.scale.set(s, s, 1);
        const sw = seg(tn, 2.4, 1.0);
        numMat.uniforms.sweepX.value = -6 + 12 * sw;
        numMat.uniforms.sweepStrength.value = sw > 0 && sw < 1 ? 0.7 * sweepGain : 0;

        rings.forEach((ring, i) => {
          const rk = easeOutCubic(seg(tn, 0.4 + i * 0.15, 1.6));
          ring.scale.setScalar(lerp(0.6, 1, rk));
          ring.rotation.z = t * (0.25 + i * 0.12) * (i % 2 ? -1 : 1) + i;
          (ring.material as THREE.MeshBasicMaterial).opacity = rk * (0.7 - i * 0.18);
        });
        glow.mat.opacity = 0.22 * easeOutCubic(seg(t, 0.5, 2));

        const ck = easeOutCubic(seg(ctx.entranceTime('caption', t), 2.2, 1));
        cap.setOpacity(ck);
        cap.group.position.y = -(1 - ck) * 0.15;
      },
      dispose: () => disposeTree(root),
    };
  },
};
