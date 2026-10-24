import * as THREE from 'three';
import type { EffectRenderer } from '../../engine/types';
import type { LookStyle } from '../../engine/look';
import { seg, lerp, easeOutCubic, easeOutBack, easeInOutCubic, disposeTree, excludeFromBounds } from '../../engine/kit';
import { formatNumber } from '../number/format';
import { parseSeries, ringShares, type DataPoint } from './series';

/** 图表区域（相对元素锚点）：宽、高、底边 */
const W = 8.4;
const H = 3.0;
const BASE = -1.45;
/** 数据开始生长的时间 */
const GROW_AT = 0.8;

interface ChartParts {
  /** 每帧更新；t 是元素的入场时间 */
  update(t: number): void;
}

interface ChartInput {
  group: THREE.Group;
  points: DataPoint[];
  accent: THREE.Color;
  style: LookStyle;
  /** 数值文字，例如 "132万" */
  valueText: (v: number) => string;
}

/** 第 i 个数据的颜色：从灰到强调色，最后一个最亮 */
const shade = (accent: THREE.Color, i: number, n: number) =>
  new THREE.Color(0x6b707c).lerp(accent, n <= 1 ? 1 : 0.35 + (0.65 * i) / (n - 1));

const nameLabel = (style: LookStyle, s: string, maxW: number) => {
  const l = style.text(s, 0.28, { role: 'muted', weight: 500, spacing: 0.04 });
  l.group.scale.setScalar(Math.min(1, maxW / l.width));
  return l;
};
const valueLabel = (style: LookStyle, s: string, color: string, maxW: number) => {
  const l = style.text(s, 0.36, { display: true, weight: 800, color });
  l.group.scale.setScalar(Math.min(1, maxW / l.width));
  return l;
};

function barChart({ group, points, accent, style, valueText }: ChartInput): ChartParts {
  const n = points.length;
  const slot = W / n;
  const bw = Math.min(1.1, slot * 0.55);
  const max = Math.max(...points.map((p) => p.value), 1e-6);
  const bars = points.map((p, i) => {
    const x = -W / 2 + slot * (i + 0.5);
    const color = shade(accent, i, n);
    const geo = new THREE.BoxGeometry(bw, 1, bw * 0.5);
    geo.translate(0, 0.5, 0);
    const mat = style.solidMaterial(color, i === n - 1 ? 0.35 : 0.12);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, BASE, 0);
    group.add(mesh);
    const h = (p.value / max) * H;
    const val = valueLabel(style, valueText(p.value), style.textColor(i === n - 1 ? 'ink' : 'body'), slot * 0.95);
    val.group.position.set(x, BASE + h + 0.3, 0.3);
    group.add(val.group);
    const name = nameLabel(style, p.label, slot * 0.9);
    name.group.position.set(x, BASE - 0.32, 0.3);
    group.add(name.group);
    return { mesh, mat, h, val, name, at: GROW_AT + i * 0.18 };
  });
  return {
    update(t) {
      for (const b of bars) {
        const k = easeOutCubic(seg(t, b.at, 1.1));
        b.mesh.scale.y = Math.max(0.001, b.h * k);
        b.mat.opacity = Math.min(1, k * 3);
        b.val.setOpacity(easeOutCubic(seg(t, b.at + 0.8, 0.5)));
        b.name.setOpacity(easeOutCubic(seg(t, b.at - 0.2, 0.6)));
      }
    },
  };
}

function lineChart({ group, points, accent, style, valueText }: ChartInput): ChartParts {
  const n = points.length;
  const max = Math.max(...points.map((p) => p.value), 1e-6);
  const xs = points.map((_, i) => (n === 1 ? 0 : -W / 2 + 0.5 + ((W - 1) * i) / (n - 1)));
  const pts = points.map((p, i) => new THREE.Vector3(xs[i], BASE + 0.15 + (p.value / max) * (H - 0.3), 0));
  const SEGS = 240, RADIAL = 8;
  const curve = n > 1 ? new THREE.CatmullRomCurve3(pts, false, 'centripetal') : null;
  const tubeGeo = curve ? new THREE.TubeGeometry(curve, SEGS, 0.035, RADIAL, false) : null;
  const tubeMat = new THREE.MeshBasicMaterial({ color: accent.clone().lerp(new THREE.Color(1, 1, 1), 0.2), transparent: true });
  if (tubeGeo) group.add(new THREE.Mesh(tubeGeo, tubeMat));

  // 底部基线
  const axis = new THREE.Mesh(new THREE.PlaneGeometry(W, 0.012), new THREE.MeshBasicMaterial({ color: style.textColor('muted'), transparent: true, opacity: 0.5 }));
  axis.position.y = BASE;
  group.add(axis);

  const dots = points.map((p, i) => {
    const dotMat = new THREE.MeshBasicMaterial({ color: style.ink, transparent: true });
    const dot = new THREE.Mesh(new THREE.CircleGeometry(0.09, 24), dotMat);
    dot.position.copy(pts[i]).setZ(0.05);
    group.add(dot);
    const glow = style.glow(accent, 0.9);
    glow.mesh.position.copy(dot.position);
    group.add(excludeFromBounds(glow.mesh));
    const val = valueLabel(style, valueText(p.value), style.textColor(i === n - 1 ? 'ink' : 'accent'), (W / n) * 0.95);
    val.group.position.set(pts[i].x, pts[i].y + 0.42, 0.3);
    group.add(val.group);
    const name = nameLabel(style, p.label, (W / n) * 0.9);
    name.group.position.set(pts[i].x, BASE - 0.32, 0.3);
    group.add(name.group);
    return { dot, dotMat, glow, val, name, at: n === 1 ? 0 : i / (n - 1) };
  });
  const DRAW = 2.2;
  return {
    update(t) {
      const k = easeInOutCubic(seg(t, GROW_AT, DRAW));
      tubeGeo?.setDrawRange(0, Math.round(k * SEGS) * RADIAL * 6);
      for (const [i, d] of dots.entries()) {
        const p = seg(k, d.at - 0.02, 0.08);
        d.dot.scale.setScalar(Math.max(0.001, p > 0 ? easeOutBack(p) : 0));
        d.dotMat.opacity = Math.min(1, p * 2);
        d.glow.mat.opacity = (i === dots.length - 1 ? 0.6 : 0.25) * p;
        d.val.setOpacity(easeOutCubic(seg(t, GROW_AT + d.at * DRAW + 0.2, 0.5)));
        d.name.setOpacity(easeOutCubic(seg(t, GROW_AT - 0.3, 0.8)));
      }
    },
  };
}

function ringChart({ group, points, accent, style, valueText }: ChartInput): ChartParts {
  const n = points.length;
  const shares = ringShares(points);
  const SEGS = 160;
  const cx = -2.3, cy = 0.05;
  const total = points.reduce((s, p) => s + p.value, 0);
  const arcs = shares.map(({ start, share }, i) => {
    const segs = Math.max(2, Math.round(SEGS * share));
    // 从正上方开始逆时针铺开，每段之间留一点缝
    const gap = Math.min(0.015, share * 0.2) * Math.PI * 2;
    const geo = new THREE.RingGeometry(1.05, 1.6, segs, 1, Math.PI / 2 + start * Math.PI * 2 + gap / 2, share * Math.PI * 2 - gap);
    const mat = new THREE.MeshBasicMaterial({ color: shade(accent, i, n), transparent: true });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(cx, cy, 0);
    group.add(mesh);
    return { geo, mat, segs, start, share };
  });
  const glow = style.glow(accent, 5);
  glow.mesh.position.set(cx, cy, -0.3);
  group.add(excludeFromBounds(glow.mesh));
  const center = valueLabel(style, valueText(total), style.textColor('ink'), 1.8);
  center.group.position.set(cx, cy + 0.12, 0.1);
  group.add(center.group);
  const centerCap = nameLabel(style, '合计', 1.5);
  centerCap.group.position.set(cx, cy - 0.3, 0.1);
  group.add(centerCap.group);

  // 图例：色块 + 名称 + 数值和占比，左对齐排在右侧
  const rowH = Math.min(0.62, 3.4 / n);
  const legend = points.map((p, i) => {
    const y = cy + ((n - 1) / 2 - i) * rowH;
    const sw = new THREE.Mesh(new THREE.CircleGeometry(0.1, 20), new THREE.MeshBasicMaterial({ color: shade(accent, i, n), transparent: true }));
    sw.position.set(0.4, y, 0);
    group.add(sw);
    const pct = total > 0 ? Math.round((p.value / total) * 100) : Math.round(100 / n);
    // 数值本身就是百分比时不再重复显示占比
    const value = valueText(p.value);
    const text = style.text(value.endsWith('%') ? `${p.label}   ${value}` : `${p.label}   ${value} · ${pct}%`, 0.32, { weight: 600 });
    text.group.scale.setScalar(Math.min(1, 4.2 / text.width));
    text.group.position.set(0.7 + (text.width * text.group.scale.x) / 2, y, 0);
    group.add(text.group);
    return { sw, text, at: GROW_AT + 0.4 + i * 0.15 };
  });
  const SWEEP = 1.8;
  return {
    update(t) {
      const k = easeInOutCubic(seg(t, GROW_AT, SWEEP));
      for (const a of arcs) {
        const f = Math.min(1, Math.max(0, (k - a.start) / a.share));
        a.geo.setDrawRange(0, Math.round(f * a.segs) * 6);
      }
      glow.mat.opacity = 0.18 * k;
      const c = easeOutCubic(seg(t, GROW_AT + SWEEP * 0.6, 0.7));
      center.setOpacity(c);
      centerCap.setOpacity(c);
      for (const l of legend) {
        const q = easeOutCubic(seg(t, l.at, 0.6));
        (l.sw.material as THREE.MeshBasicMaterial).opacity = q;
        l.text.setOpacity(q);
      }
    },
  };
}

const CHARTS: Record<string, (i: ChartInput) => ChartParts> = { bar: barChart, line: lineChart, ring: ringChart };

/** 图表：柱状、折线或环形，最多 6 个数据，带生长动画和数值 */
export const render: EffectRenderer = {
  type: 'chart',
  create(ctx, props) {
    const root = new THREE.Group();
    const { style } = ctx;
    const bg = style.backdrop(19, 0.35);
    root.add(bg.object);
    root.add(new THREE.AmbientLight(0xffffff, 0.35));
    const key = new THREE.DirectionalLight(0xffffff, 2);
    key.position.set(-4, 6, 5);
    root.add(key);

    const title = style.heading(String(props.title), 0.5);
    const titleFit = Math.min(1, 9 / title.width);
    title.group.scale.setScalar(titleFit);
    const titleEl = ctx.element('title', { x: style.alignX(title.width * titleFit), y: 2.3 });
    titleEl.add(title.group);
    root.add(titleEl);

    const series = parseSeries(String(props.labels ?? ''), String(props.values ?? ''));
    const points = series.length ? series : [{ label: '', value: 1 }];
    const unit = String(props.unit ?? '');
    const decimals = points.every((p) => Number.isInteger(p.value)) ? 0 : 1;
    const chartEl = ctx.element('chart', { y: -0.25 });
    root.add(chartEl);
    const build = CHARTS[String(props.chartType)] ?? barChart;
    const chart = build({ group: chartEl, points, accent: ctx.accent, style, valueText: (v) => formatNumber(v, decimals) + unit });

    return {
      root,
      update(t) {
        const o = easeInOutCubic(seg(t, 0, 4.5));
        const cam = ctx.camera;
        cam.position.set(lerp(2.2, 0, o), lerp(-1.2, 0.1, o), lerp(12, 10.6, o));
        cam.lookAt(0, -0.1, 0);
        bg.update(t, 0.4 * easeOutCubic(seg(t, 0, 1)));
        title.revealRise(ctx.entranceTime('title', t), 0.2, 0.05, 0.8, 0.25);
        // 数据生长是图表的内容，始终播放；换入场动画只换整体出场方式
        chart.update(t);
      },
      dispose: () => disposeTree(root),
    };
  },
};
