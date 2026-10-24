import * as THREE from 'three';
import type { EffectRenderer } from '../../engine/types';
import { seg, lerp, easeOutCubic, easeInOutCubic, disposeTree, SAFE, settleCamera } from '../../engine/kit';

/**
 * 章节页：分隔不同部分。版式：
 * - number 大编号：超大的主题色编号占左侧，章节名和说明在右侧
 * - center 居中：小编号在上，章节名居中，说明在下，编号两侧各一道细线
 * - band 左侧色块：主题色色块占左边三分之一，白色编号压在色块里，章节名在右侧
 */
export const render: EffectRenderer = {
  type: 'section',
  create(ctx, props) {
    const root = new THREE.Group();
    const { style, variant } = ctx;
    const text = (k: string) => String(props[k] ?? '');

    const bg = variant === 'band' ? null : style.backdrop(21, 0.6);
    if (bg) root.add(bg.object);
    const glow = style.glow(ctx.accent, 8);
    glow.mesh.position.set(variant === 'center' ? 0 : -2.6, 0, -2);
    glow.mesh.scale.set(1.3, 0.8, 1);
    root.add(glow.mesh);

    // ---- 色块（左侧色块版式）：从左边缘一直铺到画面外 ----
    const bandW = 4.1;
    const bandRight = SAFE.left + bandW - 0.7;
    const band = variant === 'band' ? style.accentPlane(bandW + 3, 9, { opacity: style.additive ? 0.85 : 1 }) : null;
    if (band) {
      band.mesh.geometry.translate(-(bandW + 3) / 2, 0, 0);
      band.mesh.position.set(bandRight, 0, -0.2);
      root.add(band.mesh);
    }

    // 色块上的编号：主题色很亮时用深色字；深色风格有辉光，白字压在亮色块上会糊成一片，也用深色字
    const lum = 0.2126 * ctx.accent.r + 0.7152 * ctx.accent.g + 0.0722 * ctx.accent.b; // 线性亮度
    const onBand = lum > (style.additive ? 0.12 : 0.45) ? '#0b0d12' : '#ffffff';

    // ---- 编号 ----
    const numSize = variant === 'number' ? 2.6 : variant === 'band' ? 2.1 : 0.42;
    const number = style.textBlock(text('number'), numSize, variant === 'center' ? 4 : 3.4, {
      display: true, weight: 800, maxLines: 1, align: variant === 'center' ? 'center' : 'left',
      color: variant === 'band' ? onBand : style.textColor('accent'),
      spacing: variant === 'center' ? 0.3 : 0,
    });
    // ---- 章节名、说明 ----
    const colX = variant === 'number' ? Math.max(-0.4, SAFE.left + number.width + 0.6) : variant === 'band' ? bandRight + 0.75 : 0;
    const colW = variant === 'center' ? 9.6 : SAFE.right - colX;
    const align = variant === 'center' ? 'center' as const : 'left' as const;
    const title = style.headingBlock(text('title'), variant === 'center' ? 1.0 : 0.82, colW, { maxLines: 2, align });
    const sub = style.textBlock(text('subtitle'), 0.3, colW, { role: 'muted', maxLines: 2, align, spacing: 0.06 });
    const gap = 0.45;
    const stackH = title.height + gap + sub.height;
    const numGap = 0.5;
    const top = variant === 'center' ? (stackH + number.height + numGap) / 2 - number.height - numGap : stackH / 2 + 0.05;
    const numberAt = variant === 'number' ? { x: SAFE.left + number.width / 2, y: 0 }
      : variant === 'band' ? { x: (SAFE.left - 0.2 + bandRight) / 2, y: 0 } : { x: 0, y: top + numGap + number.height / 2 };
    const numberEl = ctx.element('number', numberAt);
    numberEl.add(number.group);
    root.add(numberEl);
    // 居中版式：编号两侧的细线
    const wings = variant === 'center' ? [-1, 1].map((s) => {
      const p = style.accentPlane(1.2, 0.012);
      p.mesh.geometry.translate(s * 0.6, 0, 0);
      p.mesh.position.set(s * (number.width / 2 + 0.3), 0, 0);
      numberEl.add(p.mesh);
      return p;
    }) : [];

    const titleAt = { x: align === 'center' ? 0 : colX + title.width / 2, y: top - title.height / 2 };
    const subAt = { x: align === 'center' ? 0 : colX + sub.width / 2, y: top - title.height - gap - sub.height / 2 };
    const titleEl = ctx.element('title', titleAt);
    titleEl.add(title.group);
    root.add(titleEl);
    const subEl = ctx.element('subtitle', subAt);
    subEl.add(sub.group);
    root.add(subEl);
    // 章节名和说明之间的主题色短线（大编号、色块版式）
    const rule = variant === 'center' ? null : style.accentPlane(0.9, 0.04);
    if (rule) {
      rule.mesh.geometry.translate(0.45, 0, 0);
      rule.mesh.position.set(-title.width / 2, -title.height / 2 - gap / 2, 0);
      titleEl.add(rule.mesh);
    }

    const from: [number, number, number] = variant === 'band' ? [-1.8, 0, 10.8] : variant === 'number' ? [1.2, 0.3, 11.2] : [0, 0, 11.5];

    return {
      root,
      update(t) {
        settleCamera(ctx.camera, t, from, 4);
        bg?.update(t, easeOutCubic(seg(t, 0, 1.2)));
        glow.mat.opacity = 0.16 * easeInOutCubic(seg(t, 0.3, 2)) + 0.02 * Math.sin(t * 1.2);

        if (band) {
          const k = easeInOutCubic(seg(t, 0, 1.1));
          band.mesh.scale.x = Math.max(0.001, k);
        }

        const tn = ctx.entranceTime('number', t);
        if (variant === 'center') {
          const k = easeOutCubic(seg(tn, 0.2, 1));
          number.setOpacity(k);
          for (const w of wings) { w.mesh.scale.x = Math.max(0.001, easeInOutCubic(seg(tn, 0.5, 1))); w.mat.opacity = k; }
        } else {
          number.revealRise(tn, variant === 'band' ? 0.7 : 0.2, 0.14, 1.1, 0.6);
          number.group.position.x = lerp(variant === 'number' ? -0.5 : 0, 0, easeOutCubic(seg(tn, 0.2, 2.2)));
        }

        const tt = ctx.entranceTime('title', t);
        title.revealRise(tt, 0.6, 0.06, 0.8, 0.3);
        const sw = seg(tt, 1.8, 1.3);
        title.sweep(-7 + 14 * easeInOutCubic(sw), sw > 0 && sw < 1 ? 0.7 : 0);
        if (rule) rule.mesh.scale.x = Math.max(0.001, easeInOutCubic(seg(tt, 1.0, 0.8)));

        const sk = easeOutCubic(seg(ctx.entranceTime('subtitle', t), 1.3, 1));
        sub.setOpacity(sk);
        sub.group.position.y = -(1 - sk) * 0.12;
      },
      dispose: () => disposeTree(root),
    };
  },
};
