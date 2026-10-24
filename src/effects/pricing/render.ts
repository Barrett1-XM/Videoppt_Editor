import * as THREE from 'three';
import type { EffectContext, EffectRenderer } from '../../engine/types';
import type { LookStyle } from '../../engine/look';
import { listItems } from '../../core/effects/types';
import {
  seg, lerp, easeOutCubic, easeInOutCubic, disposeTree, roundRect, wrapText, SAFE, SAFE_W, TITLE_Y, fitRow,
} from '../../engine/kit';

interface Plan { name: string; price: string; unit: string; features: string[]; badge: string }

/** 功能列表：每行前面一个主题色的勾，返回画到的最低处 */
function drawFeatures(style: LookStyle, g: CanvasRenderingContext2D, lines: string[], x: number, y: number, maxW: number, bottom: number, size: number) {
  const lh = size * 1.8;
  g.textBaseline = 'middle';
  for (const line of lines) {
    if (y + lh > bottom) break;
    g.fillStyle = style.css('accent');
    g.font = style.font('body', size, 700);
    g.fillText('✓', x, y + lh / 2);
    g.fillStyle = style.textColor('body');
    g.font = style.font('body', size);
    g.fillText(wrapText(g, line, maxW - size * 1.5)[0] ?? '', x + size * 1.5, y + lh / 2);
    y += lh;
  }
  return y;
}

/** 角标：主题色圆角小牌子，右上角 */
function drawBadge(style: LookStyle, g: CanvasRenderingContext2D, text: string, right: number, top: number, px: number) {
  const fs = 0.17 * px;
  g.font = style.font('body', fs, 700);
  const w = g.measureText(text).width + fs * 1.4, h = fs * 1.8;
  g.fillStyle = style.css('accent');
  roundRect(g, right - w, top, w, h, h / 2);
  g.fill();
  g.fillStyle = '#ffffff';
  g.textBaseline = 'middle';
  g.textAlign = 'center';
  g.fillText(text, right - w / 2, top + h / 2);
  g.textAlign = 'left';
}

/** 价格 + 单位，同一条基线 */
function drawPrice(style: LookStyle, g: CanvasRenderingContext2D, p: Plan, x: number, base: number, size: number, maxW: number, color: string) {
  g.textBaseline = 'alphabetic';
  let fs = size;
  g.font = style.font('display', fs, 800);
  const unitGap = size * 0.12;
  const unitFs = size * 0.32;
  const measure = () => {
    g.font = style.font('display', fs, 800);
    const pw = g.measureText(p.price).width;
    g.font = style.font('body', unitFs, 500);
    return pw + (p.unit ? unitGap + g.measureText(p.unit).width : 0);
  };
  while (measure() > maxW && fs > size * 0.5) fs *= 0.92;
  g.font = style.font('display', fs, 800);
  g.fillStyle = color;
  g.fillText(p.price, x, base);
  const pw = g.measureText(p.price).width;
  if (p.unit) {
    g.font = style.font('body', unitFs, 500);
    g.fillStyle = style.textColor('muted');
    g.fillText(p.unit, x + pw + unitGap, base);
  }
}

interface Part { el: THREE.Group; update(te: number, t: number): void }

function cardsLayout(ctx: EffectContext, plans: Plan[], cy: number): Part[] {
  const { style } = ctx;
  const n = plans.length;
  const { w, xs } = fitRow(n, SAFE_W, n === 1 ? 4.2 : 3.1, 0.34);
  return plans.map((p, i) => {
    const hot = !!p.badge;
    const h = hot ? 3.85 : 3.5;
    const { mesh, mat } = style.card(w, h, (g, box, px) => {
      const pad = 0.3 * px, x = box.x + pad, maxW = box.w - pad * 2;
      if (hot) {
        g.strokeStyle = style.css('accent');
        g.lineWidth = 0.025 * px;
        roundRect(g, box.x + 1, box.y + 1, box.w - 2, box.h - 2, 0.18 * px);
        g.stroke();
        drawBadge(style, g, p.badge, box.x + box.w - pad, box.y + pad, px);
      }
      g.textBaseline = 'top';
      g.fillStyle = style.def.text.heading[0];
      g.font = style.font('heading', 0.27 * px, 700);
      g.fillText(wrapText(g, p.name, maxW - (hot ? 1.1 * px : 0))[0] ?? '', x, box.y + pad);
      const base = box.y + pad + 1.15 * px;
      drawPrice(style, g, p, x, base, 0.66 * px, maxW, hot ? style.css('accent') : style.def.text.heading[0]);
      g.fillStyle = style.tone === 'dark' ? 'rgba(255,255,255,0.14)' : 'rgba(0,0,0,0.09)';
      g.fillRect(x, base + 0.24 * px, maxW, Math.max(1, 0.01 * px));
      drawFeatures(style, g, p.features, x, base + 0.38 * px, maxW, box.y + box.h - pad * 0.6, 0.19 * px);
    }, { radius: 0.18 });
    // 推荐款整体往上提一点，比其他卡片更突出
    const y = cy + (hot ? 0.12 : 0);
    const el = ctx.element('plan' + (i + 1), { x: xs[i], y });
    el.add(mesh);
    const start = 0.7 + i * 0.3;
    return {
      el,
      update(te, t) {
        const k = easeOutCubic(seg(te, start, 1.2));
        mesh.position.set(0, lerp(-1, 0, k) + (hot ? Math.sin(t * 0.9) * 0.025 * k : 0), lerp(-2, 0, k));
        mesh.rotation.x = lerp(0.35, 0, k);
        mat.opacity = easeOutCubic(seg(te, start, 0.7));
      },
    };
  });
}

/** 单价大字：推荐款（有角标的，没有就是第一个）的价格做成超大字，右边是它包含的内容；其他套餐在左下角一行 */
function heroLayout(ctx: EffectContext, plans: Plan[]): Part[] {
  const { style } = ctx;
  let hi = plans.findIndex((p) => p.badge);
  if (hi < 0) hi = 0;
  const others = plans.map((_, i) => i).filter((i) => i !== hi);
  return plans.map((p, i) => {
    if (i === hi) {
      const el = ctx.element('plan' + (i + 1), { x: 0, y: others.length ? 0.15 : -0.1 });
      const name = style.textBlock(p.name + (p.badge ? ` · ${p.badge}` : ''), 0.32, 5, { maxLines: 1, align: 'left', weight: 700, color: style.textColor('accent'), spacing: 0.1 });
      const cw = 3.7;
      const unit = p.unit ? style.textBlock(p.unit, 0.4, 2, { maxLines: 1, align: 'left', role: 'muted' }) : null;
      // 价格 + 单位不能碰到右边的清单卡片
      const room = SAFE.right - cw - 0.45 - SAFE.left - (unit ? unit.width + 0.2 : 0);
      const price = style.headingBlock(p.price, 1.7, room, { maxLines: 1, align: 'left' });
      const left = SAFE.left;
      name.group.position.set(left + name.width / 2, 0.95, 0);
      price.group.position.set(left + price.width / 2, -0.2, 0);
      if (unit) unit.group.position.set(left + price.width + 0.2 + unit.width / 2, -0.2 - price.height / 2 + unit.height / 2 + 0.12, 0);
      const ch = Math.max(2.2, 0.75 + p.features.length * 0.42);
      const card = style.card(cw, ch, (g, box, px) => {
        const pad = 0.3 * px;
        drawFeatures(style, g, p.features, box.x + pad, box.y + pad * 0.8, box.w - pad * 2, box.y + box.h - pad * 0.5, 0.21 * px);
      }, { radius: 0.18, bar: 'left' });
      const cardX = SAFE.right - cw / 2;
      card.mesh.position.set(cardX, 0, -0.01);
      el.add(name.group, price.group, card.mesh);
      if (unit) el.add(unit.group);
      return {
        el,
        update(te) {
          name.setOpacity(easeOutCubic(seg(te, 0.7, 0.8)));
          price.revealRise(te, 0.9, 0.08, 0.9, 0.5);
          const sw = seg(te, 2.0, 1.3);
          price.sweep(-7 + 14 * easeInOutCubic(sw), sw > 0 && sw < 1 ? 0.9 : 0);
          unit?.setOpacity(easeOutCubic(seg(te, 1.5, 0.8)));
          const ck = easeOutCubic(seg(te, 1.3, 1.2));
          card.mat.opacity = ck;
          card.mesh.position.x = cardX + lerp(1, 0, ck);
        },
      };
    }
    // 其他套餐：一行小字，在大价格下面依次排开
    const j = others.indexOf(i);
    const line = style.textBlock(`${p.name}  ${p.price}${p.unit ? ' ' + p.unit : ''}`, 0.24, 2.9, { maxLines: 1, align: 'left', role: 'muted' });
    const el = ctx.element('plan' + (i + 1), { x: SAFE.left + j * 3.0 + line.width / 2, y: -1.95 });
    el.add(line.group);
    const start = 1.8 + j * 0.2;
    return {
      el,
      update(te) {
        const k = easeOutCubic(seg(te, start, 0.8));
        line.setOpacity(k);
        line.group.position.y = -(1 - k) * 0.1;
      },
    };
  });
}

/**
 * 价格套餐：1～3 档。版式：
 * - cards 卡片：每档一张卡片，有角标的推荐款加主题色描边并略高
 * - hero 单价大字：推荐款的价格做成超大字，配功能清单卡片
 */
export const render: EffectRenderer = {
  type: 'pricing',
  create(ctx, props) {
    const root = new THREE.Group();
    const { style, variant } = ctx;
    const plans: Plan[] = listItems(props, 'plans').map((it) => ({
      name: String(it.name ?? ''),
      price: String(it.price ?? ''),
      unit: String(it.unit ?? ''),
      features: String(it.features ?? '').split(/\n+/).map((s) => s.trim()).filter(Boolean),
      badge: String(it.badge ?? '').trim(),
    }));
    const bg = style.backdrop(91, 0.4);
    root.add(bg.object);
    const glow = style.glow(ctx.accent, 9);
    glow.mesh.position.set(variant === 'hero' ? -2.5 : 0, -0.2, -2);
    glow.mesh.scale.set(1.6, 0.7, 1);
    root.add(glow.mesh);

    const hero = variant === 'hero';
    const title = style.headingBlock(String(props.title), hero ? 0.42 : 0.5, SAFE_W, { maxLines: 1, align: hero ? 'left' : undefined });
    const titleEl = ctx.element('title', { x: hero ? SAFE.left + title.width / 2 : style.alignX(title.width), y: TITLE_Y });
    titleEl.add(title.group);
    root.add(titleEl);

    const noteText = String(props.note ?? '').trim();
    const note = style.textBlock(noteText || ' ', 0.21, SAFE_W, { role: 'muted', maxLines: 1, spacing: 0.1, align: hero ? 'left' : 'center' });
    const noteEl = ctx.element('note', { x: hero ? SAFE.left + note.width / 2 : 0, y: SAFE.bottom + 0.12 });
    noteEl.add(note.group);
    root.add(noteEl);

    const parts = hero ? heroLayout(ctx, plans) : cardsLayout(ctx, plans, noteText ? -0.35 : -0.45);
    for (const p of parts) root.add(p.el);

    return {
      root,
      update(t) {
        const o = easeInOutCubic(seg(t, 0, 4));
        const cam = ctx.camera;
        cam.position.set(lerp(hero ? -1.2 : 0, 0, o) + Math.sin(t * 0.18) * 0.06 * o, lerp(-0.6, 0, o), lerp(11.5, 10, o));
        cam.lookAt(0, 0, 0);
        bg.update(t, 0.4 * easeOutCubic(seg(t, 0, 1)));
        glow.mat.opacity = 0.14 * easeInOutCubic(seg(t, 0.5, 2));

        title.revealRise(ctx.entranceTime('title', t), 0.2, 0.05, 0.8, 0.25);
        parts.forEach((p, i) => p.update(ctx.entranceTime('plan' + (i + 1), t), t));
        const nk = easeOutCubic(seg(ctx.entranceTime('note', t), 2.2, 1));
        note.setOpacity(nk);
      },
      dispose: () => disposeTree(root),
    };
  },
};
