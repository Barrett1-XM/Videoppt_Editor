import * as THREE from 'three';
import type { EffectContext, EffectRenderer } from '../../engine/types';
import type { LookStyle } from '../../engine/look';
import { listItems } from '../../core/effects/types';
import {
  seg, lerp, easeOutCubic, easeInOutCubic, disposeTree, wrapText, SAFE, SAFE_W, TITLE_Y, fitRow, gridColumns, rowCenters, clamp01,
} from '../../engine/kit';

interface Item { head: string; desc: string }

const num = (i: number) => String(i + 1).padStart(2, '0');

/** 竖卡：序号 + 标题 + 描述，从上往下排。s 是字号倍数（卡片窄时变小） */
function drawCard(style: LookStyle, it: Item, i: number, s: number) {
  return (g: CanvasRenderingContext2D, box: { x: number; y: number; w: number; h: number }, px: number) => {
    const pad = 0.26 * px, x = box.x + pad, maxW = box.w - pad * 2;
    g.textBaseline = 'top';
    g.fillStyle = style.css('accent');
    g.font = style.font('display', 0.46 * s * px, 800);
    g.fillText(num(i), x, box.y + pad);
    g.fillStyle = style.def.text.heading[0];
    const hs = 0.27 * s * px;
    g.font = style.font('heading', hs, 700);
    const heads = wrapText(g, it.head, maxW).slice(0, 2);
    const headTop = box.y + pad + 0.8 * s * px;
    heads.forEach((l, k) => g.fillText(l, x, headTop + k * hs * 1.25));
    g.fillStyle = style.textColor('body');
    const ds = 0.165 * s * px;
    g.font = style.font('body', ds);
    const top = headTop + heads.length * hs * 1.25 + 0.14 * px;
    const room = Math.max(1, Math.floor((box.y + box.h - pad - top) / (ds * 1.5)));
    wrapText(g, it.desc, maxW).slice(0, room).forEach((l, k) => g.fillText(l, x, top + k * ds * 1.5));
  };
}

/** 横条：左边序号，中间标题，右边描述 */
function drawRow(style: LookStyle, it: Item, i: number, s: number) {
  return (g: CanvasRenderingContext2D, box: { x: number; y: number; w: number; h: number }, px: number) => {
    const mid = box.y + box.h / 2;
    g.textBaseline = 'middle';
    g.fillStyle = style.css('accent');
    g.font = style.font('display', 0.42 * s * px, 800);
    g.fillText(num(i), box.x + 0.3 * px, mid);
    g.fillStyle = style.def.text.heading[0];
    const hs = 0.27 * s * px;
    g.font = style.font('heading', hs, 700);
    const headX = box.x + 1.25 * px, headW = 2.55 * px;
    const heads = wrapText(g, it.head, headW).slice(0, 2);
    heads.forEach((l, k) => g.fillText(l, headX, mid + (k - (heads.length - 1) / 2) * hs * 1.22));
    g.fillStyle = style.textColor('body');
    const ds = 0.165 * s * px;
    g.font = style.font('body', ds);
    const descX = box.x + 4.05 * px;
    const maxLines = Math.max(1, Math.floor((box.h - 0.2 * px) / (ds * 1.45)));
    const lines = wrapText(g, it.desc, box.x + box.w - 0.3 * px - descX).slice(0, Math.min(3, maxLines));
    lines.forEach((l, k) => g.fillText(l, descX, mid + (k - (lines.length - 1) / 2) * ds * 1.45));
  };
}

/** 每一条在画面上的样子：一个元素（锚点在它摆正后的中心）+ 每帧的入场动画 */
interface Part { el: THREE.Group; update(te: number, t: number): void }

function cardsLayout(ctx: EffectContext, items: Item[]): Part[] {
  const { style } = ctx;
  const n = items.length;
  // 条目少时卡片放宽，画面不显得空
  const { w, xs } = fitRow(n, SAFE_W, n <= 2 ? 4.2 : n === 3 ? 3.1 : 2.9, n >= 5 ? 0.24 : n <= 2 ? 0.45 : 0.32);
  // 条目多、卡片窄时字号只缩一点，宁可描述多折几行，也不让字小到看不清
  const h = 3.25, s = Math.max(0.86, Math.min(1.1, w / 2.4));
  return items.map((it, i) => {
    const { mesh, mat } = style.card(w, h, drawCard(style, it, i, s), { radius: 0.17, bar: 'top' });
    const el = ctx.element('card' + (i + 1), { x: xs[i], y: -0.45 });
    el.add(mesh);
    const start = 0.7 + i * 0.35;
    return {
      el,
      update(te, t) {
        const k = easeOutCubic(seg(te, start, 1.3));
        mesh.position.set(lerp(xs[i] * 0.6, 0, k), Math.sin(t * 0.8 + i * 1.7) * 0.04 * k, lerp(-8, 0, k));
        mesh.rotation.set(lerp(0.5, 0, k), lerp(-0.9, 0, k), 0);
        mat.opacity = easeOutCubic(seg(te, start, 0.6));
      },
    };
  });
}

function rowsLayout(ctx: EffectContext, items: Item[]): Part[] {
  const { style } = ctx;
  const n = items.length, gap = 0.16;
  const rh = Math.min(n <= 2 ? 1.5 : 1.2, (4.15 - (n - 1) * gap) / n);
  const s = Math.max(0.78, Math.min(1, rh / 1.2));
  const top = 1.45, bottom = SAFE.bottom + 0.05;
  const total = n * rh + (n - 1) * gap;
  const y0 = (top + bottom) / 2 + total / 2 - rh / 2;
  return items.map((it, i) => {
    const { mesh, mat } = style.card(SAFE_W, rh, drawRow(style, it, i, s), { radius: 0.12, bar: 'left' });
    const el = ctx.element('card' + (i + 1), { x: 0, y: y0 - i * (rh + gap) });
    el.add(mesh);
    const start = 0.7 + i * 0.3;
    return {
      el,
      update(te) {
        const k = easeOutCubic(seg(te, start, 1.2));
        mesh.position.set(lerp(2.4, 0, k), 0, lerp(-1.5, 0, k));
        mesh.rotation.set(0, lerp(-0.25, 0, k), 0);
        mat.opacity = easeOutCubic(seg(te, start, 0.6));
      },
    };
  });
}

/** 左标题右列表、大编号共用：序号 + 小标题 + 描述，没有卡片底 */
function textItem(style: LookStyle, it: Item, i: number, o: { numSize: number; headSize: number; descSize: number; width: number; descLines: number; stacked: boolean }) {
  const group = new THREE.Group();
  const number = style.textBlock(num(i), o.numSize, 3, { display: true, weight: 800, color: style.textColor('accent'), maxLines: 1, align: 'left' });
  const head = style.headingBlock(it.head, o.headSize, o.stacked ? o.width : o.width - o.numSize * 1.6, { maxLines: o.stacked ? 2 : 1, align: 'left' });
  const desc = style.paragraph(it.desc, o.descSize, o.stacked ? o.width : o.width - o.numSize * 1.6, { maxLines: o.descLines });
  // 坐标以条目左上角为原点，最后整体移到中心
  let y = 0;
  const textX = o.stacked ? 0 : o.numSize * 1.6;
  number.group.position.set(number.width / 2, -o.numSize * 0.5, 0);
  if (o.stacked) y = -o.numSize * 1.05 - 0.18;
  // 大编号版式：序号下面一道主题色短线
  const accentLine = o.stacked ? style.accentPlane(0.5, 0.03) : null;
  if (accentLine) {
    accentLine.mesh.geometry.translate(0.25, 0, 0);
    accentLine.mesh.position.set(0, y + 0.02, 0);
    group.add(accentLine.mesh);
    y -= 0.22;
  }
  head.group.position.set(textX + head.width / 2, y - head.height / 2, 0);
  y -= head.height + 0.14;
  desc.mesh.position.set(textX + desc.width / 2, y - desc.height / 2, 0);
  y -= desc.height;
  const height = Math.max(-y, o.numSize);
  const width = o.width;
  group.add(number.group, head.group, desc.mesh);
  for (const c of group.children) {
    c.position.x -= width / 2;
    c.position.y += height / 2;
  }
  return { group, number, head, desc, accentLine, width, height };
}

function splitLayout(ctx: EffectContext, items: Item[]): Part[] {
  const { style } = ctx;
  const n = items.length;
  const colX = -0.2, colW = SAFE.right - colX;
  const slot = Math.min(n <= 2 ? 1.7 : 1.35, 5.3 / n);
  const sc = Math.max(0.8, Math.min(1, slot / 1.3));
  const ys = rowCenters(n, slot, 0, 0).map((v) => -v); // 从上往下
  return items.map((it, i) => {
    const t = textItem(style, it, i, { numSize: 0.36 * sc, headSize: 0.32 * sc, descSize: 0.175 * sc, width: colW, descLines: slot > 1.1 ? 2 : 1, stacked: false });
    const y = ys[i];
    const el = ctx.element('card' + (i + 1), { x: colX + colW / 2, y });
    el.add(t.group);
    // 条目之间的细分隔线（第一条上面不画）
    const rule = i > 0 ? style.accentPlane(colW, 0.008, { color: style.ink, opacity: style.additive ? 0.2 : 0.14 }) : null;
    if (rule) { rule.mesh.position.set(0, slot / 2, -0.01); el.add(rule.mesh); }
    const start = 0.8 + i * 0.28;
    return {
      el,
      update(te) {
        const k = easeOutCubic(seg(te, start, 1));
        t.group.position.x = lerp(0.8, 0, k);
        t.number.setOpacity(k);
        t.head.revealRise(te, start + 0.1, 0.03, 0.6, 0.15);
        t.desc.mat.opacity = easeOutCubic(seg(te, start + 0.35, 0.8));
        if (rule) { rule.mesh.scale.x = Math.max(0.001, easeInOutCubic(seg(te, start - 0.2, 0.9))); rule.mat.opacity = (style.additive ? 0.2 : 0.14) * clamp01(rule.mesh.scale.x * 2); }
      },
    };
  });
}

function numberedLayout(ctx: EffectContext, items: Item[]): Part[] {
  const { style } = ctx;
  const n = items.length;
  const cols = gridColumns(n, 3), rows = Math.ceil(n / cols);
  const gap = 0.55;
  const cw = Math.min(3.0, (SAFE_W - (cols - 1) * gap) / cols);
  const sc = rows > 1 ? 0.78 : 1;
  const cellH = rows > 1 ? 1.95 : 2.8;
  const top = 1.3, bottom = SAFE.bottom + 0.1;
  const rowYs = rowCenters(rows, cellH, 0.3, (top + bottom) / 2).reverse();
  return items.map((it, i) => {
    const r = Math.floor(i / cols), inRow = Math.min(cols, n - r * cols);
    const xs = rowCenters(inRow, cw, gap, 0);
    const t = textItem(style, it, i, { numSize: 0.95 * sc, headSize: 0.3 * sc, descSize: 0.17 * sc, width: cw, descLines: rows > 1 ? 2 : 3, stacked: true });
    const el = ctx.element('card' + (i + 1), { x: xs[i - r * cols], y: rowYs[r] });
    el.add(t.group);
    const start = 0.7 + i * 0.3;
    return {
      el,
      update(te) {
        t.number.revealRise(te, start, 0.08, 0.8, 0.4);
        t.accentLine!.mesh.scale.x = Math.max(0.001, easeInOutCubic(seg(te, start + 0.4, 0.7)));
        t.head.revealRise(te, start + 0.5, 0.03, 0.6, 0.15);
        t.desc.mat.opacity = easeOutCubic(seg(te, start + 0.8, 0.8));
      },
    };
  });
}

/**
 * 要点：2～5 条。版式：
 * - cards 竖卡：卡片依次从纵深飞入并翻转摆正
 * - rows 横条：每条一行，依次从右侧滑入
 * - split 左标题右列表：大标题占左侧，右侧是带分隔线的列表
 * - numbered 大编号：没有卡片，超大序号 + 小标题 + 描述，多于 3 条时排成两行
 */
export const render: EffectRenderer = {
  type: 'bullets',
  create(ctx, props) {
    const root = new THREE.Group();
    const { style, variant } = ctx;
    const items = listItems(props, 'items').map((it) => ({ head: String(it.head ?? ''), desc: String(it.desc ?? '') }));
    const bg = style.backdrop(55, 0.5);
    root.add(bg.object);

    const split = variant === 'split';
    const title = split
      ? style.headingBlock(String(props.title), 0.66, 3.7, { maxLines: 3, align: 'left' })
      : style.headingBlock(String(props.title), 0.5, SAFE_W, { maxLines: 1 });
    const titleEl = ctx.element('title', split ? { x: SAFE.left + title.width / 2, y: 0.15 } : { x: style.alignX(title.width), y: TITLE_Y });
    titleEl.add(title.group);
    root.add(titleEl);
    // 左标题右列表：标题下面一道主题色短线
    const bar = split ? style.accentPlane(0.8, 0.05) : null;
    if (bar) {
      bar.mesh.geometry.translate(0.4, 0, 0);
      bar.mesh.position.set(-title.width / 2, -title.height / 2 - 0.32, 0);
      titleEl.add(bar.mesh);
    }

    const layout = variant === 'rows' ? rowsLayout : split ? splitLayout : variant === 'numbered' ? numberedLayout : cardsLayout;
    const parts = layout(ctx, items);
    for (const p of parts) root.add(p.el);

    return {
      root,
      update(t) {
        const o = easeInOutCubic(seg(t, 0, 4));
        const cam = ctx.camera;
        if (variant === 'cards') {
          cam.position.set(lerp(1.5, 0, o), lerp(-0.6, 0, o), lerp(12, 10.6, o));
          cam.lookAt(0, -0.2, 0);
        } else {
          cam.position.set(lerp(split ? -1.6 : 1.2, 0, o) + Math.sin(t * 0.18) * 0.06 * o, lerp(0.4, 0, o), lerp(11.4, 10, o));
          cam.lookAt(0, 0, 0);
        }
        bg.update(t, 0.5 * easeOutCubic(seg(t, 0, 1)));

        const tt = ctx.entranceTime('title', t);
        title.revealRise(tt, 0.2, 0.05, 0.8, 0.25);
        if (bar) bar.mesh.scale.x = Math.max(0.001, easeInOutCubic(seg(tt, 0.7, 0.9)));
        parts.forEach((p, i) => p.update(ctx.entranceTime('card' + (i + 1), t), t));
      },
      dispose: () => disposeTree(root),
    };
  },
};
