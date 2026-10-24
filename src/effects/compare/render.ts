import * as THREE from 'three';
import type { EffectContext, EffectRenderer } from '../../engine/types';
import type { LookStyle } from '../../engine/look';
import {
  seg, lerp, easeOutCubic, easeInOutCubic, easeOutBack, disposeTree, canvasTexture, makeTextMaterial, cssColor, excludeFromBounds,
  formatNumber, SAFE_W, TITLE_Y,
} from '../../engine/kit';

/** 一块每帧可重画的小文字贴图（用于柱子上方滚动的数值） */
function liveLabel(style: LookStyle, color: string, size: number, sample: string) {
  const px = 140;
  const c = document.createElement('canvas');
  const g = c.getContext('2d')!;
  const font = style.font('display', px, 800);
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

/** 对比图元素的锚点高度 */
const CHART_Y = -0.3;

interface Values { lv: number; rv: number; unit: string; dec: number; leftLabel: string; rightLabel: string }

/** 倍数文字：右边比左边大时显示"2.5×"，否则不显示 */
const ratioOf = ({ lv, rv }: Values) => (lv > 0 && rv > lv ? `${formatNumber(rv / lv, rv / lv >= 10 ? 0 : 1)}×` : '');

/** 3D 柱子：两根柱子先后升起，数值跟着滚动，新一代发光，最后弹出倍数 */
function barsChart(ctx: EffectContext, chartEl: THREE.Group, v: Values, root: THREE.Group) {
  const { style } = ctx;
  const { lv, rv, unit, dec } = v;
  const maxV = Math.max(lv, rv, 1e-6);
  const maxH = 2.6, gap = 1.5, bw = 1.15;

  root.add(new THREE.AmbientLight(0xffffff, 0.25));
  const key = new THREE.DirectionalLight(0xffffff, 2.2);
  key.position.set(-4, 6, 5);
  root.add(key);
  const rim = new THREE.DirectionalLight(0xffffff, 0.8);
  rim.position.set(6, 2, -2);
  root.add(rim);

  // 坐标都相对元素锚点：base 是柱子底部的高度
  const base = -1.6 - CHART_Y;
  const glow = style.glow(ctx.accent, 7);
  glow.mesh.position.set(gap, -CHART_Y, -1.5);
  chartEl.add(excludeFromBounds(glow.mesh));

  const floor = style.glow(ctx.accent.clone().lerp(new THREE.Color(1, 1, 1), 0.6), 9);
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
  const leftMat = style.solidMaterial(new THREE.Color(style.additive ? 0x8a8f9a : 0xb9bcc4), 0);
  const rightMat = style.solidMaterial(ctx.accent, 0.3);
  const left = mkBar(-gap, leftMat);
  const right = mkBar(gap, rightMat);

  const lh = (lv / maxV) * maxH, rh = (rv / maxV) * maxH;
  const lLab = liveLabel(style, style.textColor('muted'), 0.42, formatNumber(maxV, dec) + unit);
  const rLab = liveLabel(style, style.textColor('ink'), 0.42, formatNumber(maxV, dec) + unit);
  chartEl.add(lLab.mesh, rLab.mesh);

  const mkName = (s: string, x: number, color: string) => {
    const l = style.textBlock(s, 0.26, 2.6, { weight: 500, spacing: 0.08, color, maxLines: 1 });
    l.group.position.set(x, base - 0.35, 0.4);
    chartEl.add(l.group);
    return l;
  };
  const lName = mkName(v.leftLabel, -gap, style.textColor('muted'));
  const rName = mkName(v.rightLabel, gap, style.textColor('accent'));

  const ratioText = ratioOf(v);
  const ratio = ratioText ? style.text(ratioText, 0.9, { display: true, weight: 800, color: cssColor(ctx.accent) }) : null;
  if (ratio) {
    ratio.group.position.set(gap + bw / 2 + 0.35 + ratio.width / 2, base + rh * 0.6, 0.3);
    chartEl.add(ratio.group);
  }

  return (t: number) => {
    const lk = easeOutCubic(seg(t, 0.8, 1.4));
    const rk = easeOutCubic(seg(t, 1.4, 1.8));
    left.scale.y = Math.max(0.001, lh * lk);
    right.scale.y = Math.max(0.001, rh * rk);
    leftMat.opacity = Math.min(1, lk * 3);
    rightMat.opacity = Math.min(1, rk * 3);
    if (style.additive) rightMat.emissiveIntensity = 0.2 + 0.2 * easeOutCubic(seg(t, 3, 1)) + 0.05 * Math.sin(t * 2);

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
      ratio.group.scale.setScalar(Math.max(0.001, pk > 0 ? easeOutBack(pk) : 0));
      ratio.setOpacity(Math.min(1, pk * 2));
    }
  };
}

/** 左右对半：中间一道竖线，两边各一个大数字和名称，右边（新的一方）用主题色，最后在下方弹出倍数 */
function splitChart(ctx: EffectContext, chartEl: THREE.Group, v: Values) {
  const { style } = ctx;
  const { lv, rv, unit, dec } = v;
  const colX = 2.55;
  const maxV = Math.max(lv, rv, 1e-6);
  const lNum = liveLabel(style, style.textColor('muted'), 1.05, formatNumber(maxV, dec) + unit);
  const rNum = liveLabel(style, style.textColor('ink'), 1.2, formatNumber(maxV, dec) + unit);
  const fitNum = (l: ReturnType<typeof liveLabel>) => {
    const w = (l.mesh.geometry as THREE.PlaneGeometry).parameters.width;
    l.mesh.scale.setScalar(Math.min(1, 4.4 / w));
  };
  fitNum(lNum);
  fitNum(rNum);
  lNum.mesh.position.set(-colX, 0.05, 0);
  rNum.mesh.position.set(colX, 0.05, 0);
  chartEl.add(lNum.mesh, rNum.mesh);
  const lName = style.textBlock(v.leftLabel, 0.32, 4.2, { role: 'muted', weight: 500, spacing: 0.06, maxLines: 1 });
  const rName = style.textBlock(v.rightLabel, 0.34, 4.2, { role: 'accent', weight: 700, spacing: 0.06, maxLines: 1 });
  lName.group.position.set(-colX, 1.15, 0);
  rName.group.position.set(colX, 1.15, 0);
  chartEl.add(lName.group, rName.group);

  const divider = style.accentPlane(0.02, 1, { color: style.ink, opacity: style.additive ? 0.3 : 0.18 });
  chartEl.add(divider.mesh);
  const vs = style.text('VS', 0.3, { display: true, weight: 800, role: 'muted', spacing: 0.1 });
  vs.group.position.set(0, 0.05, 0.05);
  chartEl.add(vs.group);
  const glow = style.glow(ctx.accent, 6);
  glow.mesh.position.set(colX, 0.05, -1);
  chartEl.add(excludeFromBounds(glow.mesh));

  const ratioText = ratioOf(v);
  const ratio = ratioText ? style.textBlock(`提升 ${ratioText}`, 0.42, 6, { display: true, weight: 800, color: cssColor(ctx.accent), maxLines: 1 }) : null;
  if (ratio) {
    ratio.group.position.set(colX, -1.15, 0.1);
    chartEl.add(ratio.group);
  }

  return (t: number) => {
    const dk = easeInOutCubic(seg(t, 0.4, 1.2));
    divider.mesh.scale.y = Math.max(0.001, 2.9 * dk);
    vs.setOpacity(easeOutCubic(seg(t, 1.0, 0.6)));
    const lk = easeOutCubic(seg(t, 0.7, 1.6));
    const rk = easeOutCubic(seg(t, 1.3, 1.9));
    lNum.draw(formatNumber(lv * lk, dec) + unit);
    rNum.draw(formatNumber(rv * rk, dec) + unit);
    lNum.mat.uniforms.opacity.value = Math.min(1, lk * 4);
    rNum.mat.uniforms.opacity.value = Math.min(1, rk * 4);
    lName.setOpacity(easeOutCubic(seg(t, 0.6, 0.8)));
    rName.setOpacity(easeOutCubic(seg(t, 1.2, 0.8)));
    glow.mat.opacity = 0.28 * rk;
    if (ratio) {
      const pk = seg(t, 3.2, 0.7);
      ratio.group.scale.setScalar(Math.max(0.001, pk > 0 ? easeOutBack(pk) : 0));
      ratio.setOpacity(Math.min(1, pk * 2));
    }
  };
}

/**
 * 对比：两方的数据对比。版式：
 * - bars 3D 柱子：两根柱子先后升起，新一代发光，最后弹出倍数
 * - split 左右对半：两个大数字隔着竖线对望，下方弹出"提升 N×"
 */
export const render: EffectRenderer = {
  type: 'compare',
  create(ctx, props) {
    const root = new THREE.Group();
    const { style, variant } = ctx;
    const lv = Math.max(0, Number(props.leftValue) || 0);
    const rv = Math.max(0, Number(props.rightValue) || 0);
    const values: Values = {
      lv, rv, unit: String(props.unit ?? ''), dec: Number.isInteger(lv) && Number.isInteger(rv) ? 0 : 1,
      leftLabel: String(props.leftLabel), rightLabel: String(props.rightLabel),
    };
    const bg = variant === 'split' ? style.backdrop(47, 0.4) : null;
    if (bg) root.add(bg.object);

    // 整个对比图是一个元素，锚点在图的中心
    const chartEl = ctx.element('chart', { y: CHART_Y });
    root.add(chartEl);
    const update = variant === 'split' ? splitChart(ctx, chartEl, values) : barsChart(ctx, chartEl, values, root);

    const title = style.headingBlock(String(props.title), 0.5, SAFE_W, { maxLines: 1 });
    const titleEl = ctx.element('title', { x: style.alignX(title.width), y: TITLE_Y - 0.05 });
    titleEl.add(title.group);
    root.add(titleEl);

    return {
      root,
      update(t) {
        const o = easeInOutCubic(seg(t, 0, 4));
        const cam = ctx.camera;
        if (variant === 'split') {
          cam.position.set(Math.sin(t * 0.18) * 0.08, lerp(0.6, 0, o), lerp(11.6, 10, o));
          cam.lookAt(0, 0, 0);
        } else {
          cam.position.set(lerp(-3.5, 0.3, o) + Math.sin(t * 0.3) * 0.15 * o, lerp(2.4, 0.5, o), lerp(12.5, 10.5, o));
          cam.lookAt(0, -0.1, 0);
        }
        bg?.update(t, 0.4 * easeOutCubic(seg(t, 0, 1)));
        // 柱子升起、数值滚动是对比图的内容，始终播放；换入场动画只换整体出场方式
        title.revealRise(ctx.entranceTime('title', t), 0.2, 0.05, 0.8, 0.25);
        update(t);
      },
      dispose: () => disposeTree(root),
    };
  },
};
