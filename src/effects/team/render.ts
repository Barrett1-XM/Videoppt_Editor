import * as THREE from 'three';
import type { EffectContext, EffectRenderer } from '../../engine/types';
import type { LookStyle } from '../../engine/look';
import { imageKey, listItems } from '../../core/effects/types';
import {
  seg, lerp, easeOutCubic, easeOutBack, easeInOutCubic, disposeTree, canvasTexture, cssColor, excludeFromBounds, roundRect,
  SAFE_W, TITLE_Y, fitRow, gridColumns, rowCenters, wrapText,
} from '../../engine/kit';

interface Member { name: string; role: string; img?: HTMLImageElement }

/** 头像占位：主题色渐变底 + 姓名首字 */
function paintPlaceholder(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, name: string, style: LookStyle) {
  const dark = style.tone === 'dark';
  const bg = g.createLinearGradient(x, y, x + w, y + h);
  bg.addColorStop(0, dark ? '#22252e' : '#ffffff');
  bg.addColorStop(1, cssColor(dark ? style.accent.clone().multiplyScalar(0.5) : style.accent.clone().lerp(new THREE.Color(1, 1, 1), 0.55)));
  g.fillStyle = bg;
  g.fillRect(x, y, w, h);
  g.fillStyle = dark ? 'rgba(255,255,255,0.9)' : style.def.text.heading[0];
  g.font = style.font('heading', Math.min(w, h) * 0.4, 700);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(Array.from(name || '?')[0], x + w / 2, y + h / 2 + Math.min(w, h) * 0.02);
  g.textAlign = 'start';
}

/** 把照片裁满 (x, y, w, h)，没有照片时画占位 */
function paintPhoto(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, m: Member, style: LookStyle) {
  if (!m.img) return paintPlaceholder(g, x, y, w, h, m.name, style);
  const k = Math.max(w / m.img.naturalWidth, h / m.img.naturalHeight);
  const iw = m.img.naturalWidth * k, ih = m.img.naturalHeight * k;
  g.drawImage(m.img, x + (w - iw) / 2, y + (h - ih) / 2, iw, ih);
}

interface Part { el: THREE.Group; update(te: number, t: number): void }

/** 圆头像一排：头像依次弹起，光环描边，姓名和职位淡入 */
function rowLayout(ctx: EffectContext, members: Member[]): Part[] {
  const { style } = ctx;
  const n = members.length;
  const { w, xs } = fitRow(n, SAFE_W, 3.3, 0.3);
  const R = Math.min(1.1, w * 0.36);
  const sc = R / 1.1;
  return members.map((m, i) => {
    const el = ctx.element('member' + (i + 1), { x: xs[i], y: -0.05 + (1 - sc) * 0.4 });
    const glow = style.glow(ctx.accent, R * 4);
    glow.mesh.position.z = -0.2;
    el.add(excludeFromBounds(glow.mesh));
    const S = 512;
    const c = document.createElement('canvas');
    c.width = c.height = S;
    const g = c.getContext('2d')!;
    g.beginPath();
    g.arc(S / 2, S / 2, S / 2 - 4, 0, Math.PI * 2);
    g.clip();
    paintPhoto(g, 0, 0, S, S, m, style);
    const photoMat = new THREE.MeshBasicMaterial({ map: canvasTexture(c), transparent: true });
    const photo = new THREE.Mesh(new THREE.CircleGeometry(R, 64), photoMat);
    el.add(photo);
    // 光环：环形几何体，用 drawRange 做"描边"动画（三角形按角度顺序排列）
    const ringGeo = new THREE.RingGeometry(R + 0.06, R + 0.11, 96, 1, Math.PI / 2, Math.PI * 2);
    const ringMat = new THREE.MeshBasicMaterial({ color: ctx.accent, transparent: true });
    el.add(new THREE.Mesh(ringGeo, ringMat));
    const name = style.textBlock(m.name, 0.42 * Math.max(0.75, sc), w * 0.95, { display: true, weight: 700, role: 'ink', maxLines: 1 });
    name.group.position.y = -R - 0.5;
    el.add(name.group);
    const role = style.textBlock(m.role, 0.26 * Math.max(0.8, sc), w * 0.95, { role: 'muted', weight: 500, spacing: 0.04, maxLines: 2 });
    role.group.position.y = -R - 0.98 - (role.height - 0.26) / 2;
    el.add(role.group);
    const start = 0.7 + i * 0.3;
    return {
      el,
      update(te, t) {
        const k = seg(te, start, 0.9);
        photo.scale.setScalar(Math.max(0.001, k > 0 ? easeOutBack(k) : 0));
        photo.position.y = lerp(-0.6, 0, easeOutCubic(k));
        photoMat.opacity = Math.min(1, k * 2);
        const ringK = easeInOutCubic(seg(te, start + 0.3, 1));
        ringGeo.setDrawRange(0, Math.round(ringK * 96) * 6);
        ringMat.opacity = 0.9;
        glow.mat.opacity = 0.18 * ringK + 0.04 * Math.sin(t * 1.5 + i);
        name.revealRise(te, start + 0.6, 0.04, 0.7, 0.2);
        role.setOpacity(easeOutCubic(seg(te, start + 1, 0.8)));
      },
    };
  });
}

/** 照片卡片：竖版照片 + 姓名 + 职位，卡片依次升起；多于 4 人时排两行 */
function cardsLayout(ctx: EffectContext, members: Member[]): Part[] {
  const { style } = ctx;
  const n = members.length;
  const cols = gridColumns(n, 4), rows = Math.ceil(n / cols);
  const gap = 0.32;
  const { w } = fitRow(cols, SAFE_W, 2.7, gap);
  const h = rows > 1 ? 2.05 : Math.min(3.9, w * 1.45);
  const rowYs = rowCenters(rows, h, 0.25, -0.5).reverse();
  return members.map((m, i) => {
    const r = Math.floor(i / cols), inRow = Math.min(cols, n - r * cols);
    const xs = rowCenters(inRow, w, gap, 0);
    const { mesh, mat } = style.card(w, h, (g, box, px) => {
      const pad = 0.12 * px;
      const textH = (rows > 1 ? 0.62 : 0.85) * px;
      const pw = box.w - pad * 2, ph = box.h - pad * 2 - textH;
      g.save();
      roundRect(g, box.x + pad, box.y + pad, pw, ph, 0.1 * px);
      g.clip();
      paintPhoto(g, box.x + pad, box.y + pad, pw, ph, m, style);
      g.restore();
      const ty = box.y + pad + ph + 0.14 * px;
      const ns = (rows > 1 ? 0.24 : 0.3) * px;
      g.textBaseline = 'top';
      g.fillStyle = style.def.text.heading[0];
      g.font = style.font('display', ns, 700);
      g.fillText(wrapText(g, m.name, pw)[0] ?? '', box.x + pad + 0.06 * px, ty);
      g.fillStyle = style.textColor('muted');
      g.font = style.font('body', ns * 0.62, 500);
      g.fillText(wrapText(g, m.role, pw)[0] ?? '', box.x + pad + 0.06 * px, ty + ns * 1.25);
    }, { radius: 0.16, bar: 'top' });
    const el = ctx.element('member' + (i + 1), { x: xs[i - r * cols], y: rowYs[r] });
    el.add(mesh);
    const start = 0.7 + i * 0.22;
    return {
      el,
      update(te) {
        const k = easeOutCubic(seg(te, start, 1.1));
        mesh.position.set(0, lerp(-1.2, 0, k), lerp(-2, 0, k));
        mesh.rotation.x = lerp(0.35, 0, k);
        mat.opacity = easeOutCubic(seg(te, start, 0.6));
      },
    };
  });
}

/**
 * 团队：1～6 位成员。版式：
 * - row 圆头像一排：头像依次弹起，光环描边
 * - cards 照片卡片：竖版照片卡依次升起，适合有正式照片的团队
 */
export const render: EffectRenderer = {
  type: 'team',
  create(ctx, props) {
    const root = new THREE.Group();
    const { style, variant } = ctx;
    const members = listItems(props, 'members').map((it, i) => ({
      name: String(it.name ?? ''), role: String(it.role ?? ''), img: ctx.images[imageKey('members', i, 'photo')],
    }));
    const bg = style.backdrop(71, 0.45);
    root.add(bg.object);

    const title = style.headingBlock(String(props.title), 0.5, SAFE_W, { maxLines: 1 });
    const titleEl = ctx.element('title', { x: style.alignX(title.width), y: TITLE_Y });
    titleEl.add(title.group);
    root.add(titleEl);

    const parts = (variant === 'cards' ? cardsLayout : rowLayout)(ctx, members);
    for (const p of parts) root.add(p.el);

    return {
      root,
      update(t) {
        const o = easeInOutCubic(seg(t, 0, 4.5));
        const cam = ctx.camera;
        cam.position.set(lerp(-1.2, 0, o), lerp(-0.8, 0, o), lerp(12, 10.4, o));
        cam.lookAt(0, -0.1, 0);
        bg.update(t, 0.45 * easeOutCubic(seg(t, 0, 1)));
        title.revealRise(ctx.entranceTime('title', t), 0.2, 0.05, 0.8, 0.25);
        parts.forEach((p, i) => p.update(ctx.entranceTime('member' + (i + 1), t), t));
      },
      dispose: () => disposeTree(root),
    };
  },
};
