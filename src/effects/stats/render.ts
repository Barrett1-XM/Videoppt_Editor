import * as THREE from 'three';
import type { EffectContext, EffectRenderer } from '../../engine/types';
import { listItems } from '../../core/effects/types';
import {
  seg, lerp, easeOutCubic, easeOutExpo, easeInOutCubic, disposeTree, formatNumber, fitScale,
  SAFE, SAFE_W, TITLE_Y, fitRow, rowCenters,
} from '../../engine/kit';

interface Stat { prefix: string; value: number; decimals: number; unit: string; label: string }

/** 一个滚动的数字：每帧按进度重画 */
function counter(ctx: EffectContext, s: Stat, size: number, maxW: number, align: 'left' | 'center' | 'right') {
  const { style } = ctx;
  const live = style.liveText(s.prefix + formatNumber(s.value, s.decimals), size, {
    align, unit: s.unit ? { text: s.unit, color: style.textColor('accent'), scale: 0.42 } : undefined,
  });
  const k = fitScale(live.width, maxW);
  live.mesh.scale.setScalar(k);
  let last = '';
  return {
    mesh: live.mesh,
    mat: live.mat,
    width: live.width * k,
    height: live.height * k,
    /** 平面本身的宽（比内容宽，两边留了边） */
    planeW: (live.mesh.geometry as THREE.PlaneGeometry).parameters.width * k,
    /** 内容右边缘 / 左边缘到平面边缘的距离（对齐其他文字用） */
    inset: live.inset * k,
    /** p 是 0～1 的滚动进度 */
    set(p: number) {
      const str = s.prefix + formatNumber(s.value * p, s.decimals);
      if (str !== last) { live.draw(str); last = str; }
    },
  };
}

interface Part { el: THREE.Group; update(te: number, t: number): void }

/** 并排：数字一字排开，说明在下面，中间是细竖线 */
function rowLayout(ctx: EffectContext, stats: Stat[]): Part[] {
  const { style } = ctx;
  const n = stats.length;
  const { w, xs } = fitRow(n, SAFE_W, 3.3, 0.3);
  const size = n >= 4 ? 0.95 : 1.2;
  return stats.map((s, i) => {
    const el = ctx.element('stat' + (i + 1), { x: xs[i], y: -0.2 });
    const num = counter(ctx, s, size, w - 0.2, 'center');
    num.mesh.position.y = 0.3;
    const label = style.textBlock(s.label, 0.3, w - 0.2, { role: 'muted', maxLines: 2, spacing: 0.08 });
    label.group.position.y = 0.3 - num.height / 2 - 0.3 - label.height / 2;
    el.add(num.mesh, label.group);
    const rule = i > 0 ? style.accentPlane(0.01, 1.9, { color: style.ink, opacity: style.additive ? 0.22 : 0.16 }) : null;
    if (rule) { rule.mesh.position.set(-(xs[i] - xs[i - 1]) / 2, 0, -0.01); el.add(rule.mesh); }
    const start = 0.6 + i * 0.25;
    return {
      el,
      update(te, t) {
        const k = easeOutCubic(seg(te, start, 1));
        num.mat.opacity = k;
        num.mesh.position.y = 0.3 - (1 - k) * 0.35;
        num.set(easeOutExpo(seg(t, start, 2.4)));
        label.setOpacity(easeOutCubic(seg(te, start + 0.5, 0.9)));
        if (rule) { rule.mesh.scale.y = Math.max(0.001, easeInOutCubic(seg(te, start - 0.1, 0.9))); }
      },
    };
  });
}

/** 卡片：每个数字一张卡，说明画在卡片底部，数字浮在卡片上方 */
function cardsLayout(ctx: EffectContext, stats: Stat[]): Part[] {
  const { style } = ctx;
  const n = stats.length;
  const { w, xs } = fitRow(n, SAFE_W, 3.2, n >= 4 ? 0.24 : 0.34);
  const h = 3.4;
  const size = n >= 4 ? 0.9 : 1.1;
  return stats.map((s, i) => {
    const el = ctx.element('stat' + (i + 1), { x: xs[i], y: -0.45 });
    const card = style.card(w, h, (g, box, px) => {
      const pad = 0.26 * px;
      g.textBaseline = 'alphabetic';
      g.fillStyle = style.textColor('body');
      g.font = style.font('body', 0.27 * px, 500);
      g.fillText(s.label, box.x + pad, box.y + box.h - pad);
      g.fillStyle = style.css('accent');
      g.fillRect(box.x + pad, box.y + pad, 0.42 * px, 0.05 * px);
    }, { radius: 0.18 });
    const num = counter(ctx, s, size, w - 0.5, 'left');
    // 数字贴卡片左侧内边距，卡片中间偏上
    num.mesh.position.set(-w / 2 + 0.3 - num.inset + num.planeW / 2, 0.15, 0.02);
    el.add(card.mesh, num.mesh);
    const start = 0.6 + i * 0.25;
    return {
      el,
      update(te, t) {
        const k = easeOutCubic(seg(te, start, 1.2));
        card.mesh.position.y = lerp(-0.6, 0, k);
        card.mat.opacity = k;
        num.mat.opacity = easeOutCubic(seg(te, start + 0.3, 0.8));
        num.mesh.position.y = 0.15 + lerp(-0.6, 0, k);
        num.set(easeOutExpo(seg(t, start + 0.3, 2.4)));
      },
    };
  });
}

/** 列表：标题在左，右侧每行一个数字，说明在行左边、数字靠右，行之间有细线 */
function listLayout(ctx: EffectContext, stats: Stat[]): Part[] {
  const { style } = ctx;
  const n = stats.length;
  const colX = -0.3, colW = SAFE.right - colX;
  const slot = Math.min(1.25, 4.8 / n);
  const ys = rowCenters(n, slot, 0, -0.05).map((v) => -v);
  const size = Math.min(0.9, slot * 0.66);
  return stats.map((s, i) => {
    const el = ctx.element('stat' + (i + 1), { x: colX + colW / 2, y: ys[i] });
    const num = counter(ctx, s, size, colW * 0.55, 'right');
    num.mesh.position.set(colW / 2 - num.planeW / 2 + num.inset, -0.02, 0);
    const label = style.textBlock(s.label, 0.32, colW * 0.42, { maxLines: 1, align: 'left' });
    label.group.position.set(-colW / 2 + label.width / 2, 0, 0);
    el.add(num.mesh, label.group);
    const rule = style.accentPlane(colW, 0.008, { color: style.ink, opacity: style.additive ? 0.22 : 0.15 });
    rule.mesh.position.set(0, -slot / 2, -0.01);
    el.add(rule.mesh);
    const start = 0.7 + i * 0.25;
    return {
      el,
      update(te, t) {
        const k = easeOutCubic(seg(te, start, 1));
        label.setOpacity(k);
        label.group.position.x = -colW / 2 + label.width / 2 + lerp(0.5, 0, k);
        num.mat.opacity = k;
        num.set(easeOutExpo(seg(t, start, 2.4)));
        rule.mesh.scale.x = Math.max(0.001, easeInOutCubic(seg(te, start - 0.2, 1)));
      },
    };
  });
}

/**
 * 数据组：2～4 个数字一起滚动。版式：
 * - row 并排：数字一字排开，下面是说明，细竖线分隔
 * - cards 卡片：每个数字一张卡片，依次升起
 * - list 列表：左标题，右侧逐行列出，数字靠右对齐
 */
export const render: EffectRenderer = {
  type: 'stats',
  create(ctx, props) {
    const root = new THREE.Group();
    const { style, variant } = ctx;
    const stats: Stat[] = listItems(props, 'items').map((it) => ({
      prefix: String(it.prefix ?? ''),
      value: Number(it.value) || 0,
      decimals: Math.max(0, Math.min(3, Math.round(Number(it.decimals) || 0))),
      unit: String(it.unit ?? ''),
      label: String(it.label ?? ''),
    }));
    const bg = style.backdrop(64, 0.5);
    root.add(bg.object);
    const glow = style.glow(ctx.accent, 9);
    glow.mesh.position.set(0, -0.3, -2);
    glow.mesh.scale.set(1.8, 0.6, 1);
    root.add(glow.mesh);

    const list = variant === 'list';
    const title = list
      ? style.headingBlock(String(props.title), 0.7, 3.8, { maxLines: 3, align: 'left' })
      : style.headingBlock(String(props.title), 0.5, SAFE_W, { maxLines: 1 });
    const titleEl = ctx.element('title', list ? { x: SAFE.left + title.width / 2, y: 0.1 } : { x: style.alignX(title.width), y: TITLE_Y });
    titleEl.add(title.group);
    root.add(titleEl);
    const bar = list ? style.accentPlane(0.8, 0.05) : null;
    if (bar) {
      bar.mesh.geometry.translate(0.4, 0, 0);
      bar.mesh.position.set(-title.width / 2, -title.height / 2 - 0.32, 0);
      titleEl.add(bar.mesh);
    }

    const parts = (list ? listLayout : variant === 'cards' ? cardsLayout : rowLayout)(ctx, stats);
    for (const p of parts) root.add(p.el);

    return {
      root,
      update(t) {
        const o = easeInOutCubic(seg(t, 0, 4));
        const cam = ctx.camera;
        cam.position.set(lerp(list ? -1.4 : 0, 0, o) + Math.sin(t * 0.18) * 0.06 * o, lerp(-0.5, 0, o), lerp(11.6, 10, o));
        cam.lookAt(0, 0, 0);
        bg.update(t, 0.5 * easeOutCubic(seg(t, 0, 1)));
        glow.mat.opacity = 0.14 * easeInOutCubic(seg(t, 0.5, 2));

        const tt = ctx.entranceTime('title', t);
        title.revealRise(tt, 0.2, 0.05, 0.8, 0.25);
        if (bar) bar.mesh.scale.x = Math.max(0.001, easeInOutCubic(seg(tt, 0.7, 0.9)));
        parts.forEach((p, i) => p.update(ctx.entranceTime('stat' + (i + 1), t), t));
      },
      dispose: () => disposeTree(root),
    };
  },
};
