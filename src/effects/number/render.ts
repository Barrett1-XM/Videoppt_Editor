import * as THREE from 'three';
import type { EffectRenderer } from '../../engine/types';
import {
  seg, lerp, easeOutCubic, easeOutExpo, easeInOutCubic, disposeTree, canvasTexture, makeTextMaterial, cssColor, excludeFromBounds,
  formatNumber, SAFE,
} from '../../engine/kit';

/**
 * 数字滚动：大数字从 0 滚到目标值。版式：
 * - center 居中：数字居中，背后光环旋转，说明在下
 * - side 左数字右说明：数字占左侧，一道竖线隔开，右侧是较大的说明文字
 * - giant 超大数字：数字几乎占满画面宽度，说明压在左下
 */
export const render: EffectRenderer = {
  type: 'number',
  create(ctx, props) {
    const root = new THREE.Group();
    const { style, variant } = ctx;
    const value = Number(props.value) || 0;
    const decimals = Math.max(0, Math.min(3, Math.round(Number(props.decimals) || 0)));
    const prefix = String(props.prefix ?? '');
    const unit = String(props.unit ?? '');
    const accentCss = cssColor(ctx.accent);
    const [numTop, numBottom] = style.def.text.heading;
    const centered = variant === 'center';

    const bg = style.backdrop(33, variant === 'giant' ? 0.3 : 0.5);
    root.add(bg.object);
    const glow = style.glow(ctx.accent, 8);
    glow.mesh.position.set(centered ? 0 : -2, 0, -1.5);
    root.add(glow.mesh);

    // 数字贴图：按最终数值的宽度定尺寸，每帧重画。居中版式数字在贴图里居中，其他版式靠左（滚动时左边缘不动）
    const px = 320, upx = 110;
    const c = document.createElement('canvas');
    const g2 = c.getContext('2d')!;
    const numFont = style.font('display', px);
    const unitFont = style.font('display', upx);
    g2.font = numFont;
    const numW = g2.measureText(prefix + formatNumber(value, decimals)).width;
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
      const x0 = centered ? (c.width - (sw + unitW)) / 2 : 20;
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
    const worldH = variant === 'giant' ? 3.9 : variant === 'side' ? 2.0 : 2.0;
    const maxW = variant === 'giant' ? SAFE.right - SAFE.left + 0.2 : variant === 'side' ? 5.4 : 9.5;
    let worldW = (c.width / c.height) * worldH;
    const fit = Math.min(1, maxW / worldW);
    worldW *= fit;
    const numMat = makeTextMaterial(tex);
    const sweepGain = style.def.sweep;
    const num = new THREE.Mesh(new THREE.PlaneGeometry(worldW, worldH * fit), numMat);
    // 贴图左右各留了 20 像素，靠左版式往左挪一点，让数字的视觉左边缘对齐安全区
    const inset = (20 / c.width) * worldW;
    const numberAt = centered ? { x: style.alignX(worldW), y: 0.25 }
      : variant === 'side' ? { x: SAFE.left - inset + worldW / 2, y: 0.1 } : { x: SAFE.left - inset + worldW / 2, y: 0.45 };
    const numberEl = ctx.element('number', numberAt);
    numberEl.add(num);
    root.add(numberEl);

    const rings: THREE.Mesh[] = [];
    if (centered) {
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
    }

    // 说明：居中版式一行；左数字右说明是较大的多行文字；超大数字压在左下
    const caption = String(props.caption);
    const cap = centered
      ? style.textBlock(caption, 0.3, 9, { weight: 500, spacing: 0.12, maxLines: 1 })
      : variant === 'side'
        ? style.headingBlock(caption, 0.4, SAFE.right - 0.75 - (SAFE.left + 5.6), { maxLines: 3, align: 'left', gradient: [style.textColor('body'), style.textColor('body')] })
        : style.textBlock(caption, 0.32, 8, { weight: 500, spacing: 0.06, maxLines: 1, align: 'left' });
    const capX = centered ? style.alignX(cap.width) : variant === 'side' ? SAFE.left + 6.35 + cap.width / 2 : SAFE.left + cap.width / 2;
    const capY = centered ? -1.55 : variant === 'side' ? 0.1 : -1.85;
    const capEl = ctx.element('caption', { x: capX, y: capY });
    capEl.add(cap.group);
    root.add(capEl);

    // 左数字右说明：竖向分隔线（不是元素）
    const divider = variant === 'side' ? style.accentPlane(0.02, 1) : null;
    if (divider) {
      divider.mesh.position.set(SAFE.left + 5.95, 0.1, 0);
      root.add(divider.mesh);
    }
    // 超大数字：数字下方一道细长的主题色线
    const under = variant === 'giant' ? style.accentPlane(1, 0.03) : null;
    if (under) {
      under.mesh.geometry.translate(0.5, 0, 0);
      under.mesh.position.set(SAFE.left, -1.35, 0);
      root.add(under.mesh);
    }

    let lastShown = NaN;
    return {
      root,
      update(t) {
        const cam = ctx.camera;
        if (centered) cam.position.set(Math.sin(t * 0.2) * 0.3, 0, lerp(12, 10, easeOutCubic(seg(t, 0, 3))));
        else cam.position.set(lerp(-1.4, 0, easeInOutCubic(seg(t, 0, 3.5))) + Math.sin(t * 0.18) * 0.08, 0, lerp(11.5, 10, easeOutCubic(seg(t, 0, 3.5))));
        cam.lookAt(0, 0, 0);
        bg.update(t, 0.6 * easeOutCubic(seg(t, 0, 1)));

        const k = easeOutExpo(seg(t, 0.3, 2.2));
        const shown = Number((value * k).toFixed(decimals));
        if (shown !== lastShown) { draw(shown); lastShown = shown; }
        // 数字滚动是内容本身，始终播放；淡入、放大、扫光、光环属于入场，可被替换
        const tn = ctx.entranceTime('number', t);
        numMat.uniforms.opacity.value = easeOutCubic(seg(tn, 0.2, 0.6));
        const s = lerp(centered ? 0.85 : 0.94, 1, easeOutCubic(seg(tn, 0.2, 2.4)));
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
        if (divider) {
          const dk = easeInOutCubic(seg(t, 1.2, 1));
          divider.mesh.scale.y = Math.max(0.001, 2.2 * dk);
          divider.mat.opacity = dk;
        }
        if (under) under.mesh.scale.x = Math.max(0.001, (SAFE.right - SAFE.left) * easeInOutCubic(seg(t, 1.6, 1.4)));

        const ck = easeOutCubic(seg(ctx.entranceTime('caption', t), 2.2, 1));
        if (variant === 'side') cap.revealRise(ctx.entranceTime('caption', t), 1.6, 0.03, 0.7, 0.18);
        else {
          cap.setOpacity(ck);
          cap.group.position.y = -(1 - ck) * 0.15;
        }
      },
      dispose: () => disposeTree(root),
    };
  },
};
