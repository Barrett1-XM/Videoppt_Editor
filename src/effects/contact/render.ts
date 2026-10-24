import * as THREE from 'three';
import type { EffectContext, EffectRenderer } from '../../engine/types';
import { listItems } from '../../core/effects/types';
import {
  seg, lerp, easeOutCubic, easeInOutCubic, disposeTree, canvasTexture, roundRect, SAFE, SAFE_W, TITLE_Y, fitRow, settleCamera,
} from '../../engine/kit';

interface Line { label: string; value: string }

/** 二维码：白色圆角底板 + 二维码图片（完整放下，不裁切），下面一行说明 */
function qrPanel(ctx: EffectContext, size: number, labelText: string) {
  const { style } = ctx;
  const group = new THREE.Group();
  const PX = 256;
  const c = document.createElement('canvas');
  c.width = c.height = Math.round(size * PX);
  const g = c.getContext('2d')!;
  // 深色风格有辉光，纯白底板会糊出一圈光晕、影响扫码，压暗一点点
  const dark = style.tone === 'dark';
  g.fillStyle = dark ? '#d6d9e0' : '#ffffff';
  roundRect(g, 0, 0, c.width, c.height, 0.16 * PX);
  g.fill();
  if (!dark) {
    g.strokeStyle = 'rgba(0,0,0,0.08)';
    g.lineWidth = 3;
    roundRect(g, 1.5, 1.5, c.width - 3, c.height - 3, 0.16 * PX);
    g.stroke();
  }
  const backMat = new THREE.MeshBasicMaterial({ map: canvasTexture(c), transparent: true, depthWrite: false });
  const back = new THREE.Mesh(new THREE.PlaneGeometry(size, size), backMat);
  const inner = size - 0.3;
  const img = style.imagePanel(ctx.images.qr, inner, inner, { radius: 0.06, fit: 'contain', border: false, hint: '上传二维码' });
  img.mesh.position.z = 0.01;
  if (dark && ctx.images.qr) img.mat.color.setScalar(0.84);
  group.add(back, img.mesh);
  const label = labelText.trim() ? style.textBlock(labelText, 0.22, Math.max(size + 1, 3), { role: 'muted', maxLines: 1, spacing: 0.1 }) : null;
  if (label) { label.group.position.y = -size / 2 - 0.3; group.add(label.group); }
  return {
    group,
    height: size + (label ? 0.3 + label.height / 2 + 0.11 : 0),
    setOpacity(a: number) { backMat.opacity = a; img.mat.opacity = a; label?.setOpacity(a); },
  };
}

/** 一行联系方式：小号的名称在上，内容在下 */
function lineBlock(ctx: EffectContext, l: Line, maxW: number, align: 'left' | 'center', size: number) {
  const { style } = ctx;
  const group = new THREE.Group();
  const label = style.textBlock(l.label, size * 0.68, maxW, { role: 'muted', maxLines: 1, align, spacing: 0.15, weight: 600 });
  const value = style.textBlock(l.value, size, maxW, { role: 'ink', maxLines: align === 'center' ? 2 : 1, align, weight: 600 });
  const gap = size * 0.35;
  const height = label.height + gap + value.height;
  const x = (w: number) => (align === 'left' ? w / 2 : 0);
  label.group.position.set(x(label.width), height / 2 - label.height / 2, 0);
  value.group.position.set(x(value.width), -height / 2 + value.height / 2, 0);
  group.add(label.group, value.group);
  return { group, label, value, height, width: Math.max(label.width, value.width) };
}

/**
 * 联系方式：结尾页。版式：
 * - side 左文右码：标题和各行联系方式靠左，二维码在右侧
 * - center 居中：标题在上，二维码居中，联系方式在底部排成一行
 */
export const render: EffectRenderer = {
  type: 'contact',
  create(ctx, props) {
    const root = new THREE.Group();
    const { style, variant } = ctx;
    const side = variant === 'side';
    const lines: Line[] = listItems(props, 'lines').map((it) => ({ label: String(it.label ?? ''), value: String(it.value ?? '') }));

    const bg = style.backdrop(13, 0.5);
    root.add(bg.object);
    const glow = style.glow(ctx.accent, 8);
    glow.mesh.position.set(side ? 2.6 : 0, side ? 0 : 0.2, -2);
    root.add(glow.mesh);

    // ---- 二维码 ----
    const qrSize = side ? 2.9 : 2.2;
    const qr = qrPanel(ctx, qrSize, String(props.qrLabel ?? ''));
    const qrAt = side ? { x: SAFE.right - qrSize / 2 - 0.2, y: 0.15 } : { x: 0, y: 0.15 };
    const qrEl = ctx.element('qr', qrAt);
    qrEl.add(qr.group);
    root.add(qrEl);

    // ---- 标题 ----
    const colW = side ? qrAt.x - qrSize / 2 - 0.8 - SAFE.left : SAFE_W;
    const title = side
      ? style.headingBlock(String(props.title), 0.72, colW, { maxLines: 2, align: 'left' })
      : style.headingBlock(String(props.title), 0.52, SAFE_W, { maxLines: 1, align: 'center' });

    // ---- 联系方式 ----
    const n = lines.length;
    const size = side ? (n >= 4 ? 0.3 : 0.34) : n >= 4 ? 0.24 : 0.27;
    const row = side ? null : fitRow(n, SAFE_W, 3.2, 0.3);
    const blocks = lines.map((l) => lineBlock(ctx, l, side ? colW : row!.w, side ? 'left' : 'center', size));

    // 左文右码：标题 + 各行整体竖直居中
    const rowGap = n >= 4 ? 0.32 : 0.42;
    const linesH = blocks.reduce((s, b) => s + b.height, 0) + Math.max(0, n - 1) * rowGap;
    const titleGap = 0.7;
    const stack = title.height + titleGap + linesH;
    const top = side ? stack / 2 + 0.05 : TITLE_Y + title.height / 2;
    const titleAt = side ? { x: SAFE.left + title.width / 2, y: top - title.height / 2 } : { x: 0, y: TITLE_Y };
    const titleEl = ctx.element('title', titleAt);
    titleEl.add(title.group);
    root.add(titleEl);
    const bar = side ? style.accentPlane(0.8, 0.05) : null;
    if (bar) {
      bar.mesh.geometry.translate(0.4, 0, 0);
      bar.mesh.position.set(-title.width / 2, -title.height / 2 - titleGap / 2, 0);
      titleEl.add(bar.mesh);
    }

    const lineY0 = top - title.height - titleGap;
    let y = lineY0;
    const lineEls = blocks.map((b, i) => {
      const at = side ? { x: SAFE.left, y: y - b.height / 2 } : { x: row!.xs[i], y: SAFE.bottom + 0.15 + b.height / 2 };
      y -= b.height + rowGap;
      const el = ctx.element('line' + (i + 1), at);
      el.add(b.group);
      root.add(el);
      return el;
    });
    // 居中版式：联系方式之间的细竖线
    const dividers = side ? [] : blocks.slice(1).map((b, i) => {
      const d = style.accentPlane(0.01, b.height, { color: style.ink, opacity: style.additive ? 0.22 : 0.15 });
      d.mesh.position.set(-(row!.xs[i + 1] - row!.xs[i]) / 2, 0, -0.01);
      lineEls[i + 1].add(d.mesh);
      return d;
    });

    return {
      root,
      update(t) {
        settleCamera(ctx.camera, t, side ? [-1, 0.3, 11] : [0, -0.4, 11.4], 4.5);
        bg.update(t, 0.5 * easeOutCubic(seg(t, 0, 1)));
        glow.mat.opacity = 0.16 * easeInOutCubic(seg(t, 0.8, 2));

        const tt = ctx.entranceTime('title', t);
        title.revealRise(tt, 0.2, 0.05, 0.8, 0.25);
        if (bar) bar.mesh.scale.x = Math.max(0.001, easeInOutCubic(seg(tt, 0.7, 0.9)));

        blocks.forEach((b, i) => {
          const te = ctx.entranceTime('line' + (i + 1), t);
          const start = 0.8 + i * 0.2;
          const k = easeOutCubic(seg(te, start, 0.9));
          b.label.setOpacity(k);
          b.value.setOpacity(easeOutCubic(seg(te, start + 0.15, 0.9)));
          b.group.position.x = side ? lerp(-0.4, 0, k) : 0;
          b.group.position.y = side ? 0 : lerp(-0.25, 0, k);
          if (i > 0 && dividers[i - 1]) dividers[i - 1].mesh.scale.y = Math.max(0.001, k);
        });

        const tq = ctx.entranceTime('qr', t);
        const qk = easeOutCubic(seg(tq, 1.2, 1.1));
        qr.setOpacity(qk);
        qr.group.scale.setScalar(lerp(0.9, 1, qk));
        qr.group.rotation.y = lerp(side ? -0.5 : 0.4, 0, qk);
      },
      dispose: () => disposeTree(root),
    };
  },
};
