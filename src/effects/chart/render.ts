import * as THREE from 'three';
import type { EffectRenderer } from '../../engine/types';
import type { LookStyle } from '../../engine/look';
import { listItems } from '../../core/effects/types';
import {
  seg, lerp, easeOutCubic, easeOutBack, easeInOutCubic, disposeTree, excludeFromBounds, formatNumber, SAFE, SAFE_W, TITLE_Y,
} from '../../engine/kit';
import { seriesOf, ringShares, type DataPoint } from './series';

/** 数据开始生长的时间 */
const GROW_AT = 0.8;

interface ChartParts {
  /** 每帧更新；t 是元素的入场时间 */
  update(t: number): void;
}

/** 图表区域（相对元素锚点）：宽、高、底边高度 */
interface Frame { W: number; H: number; BASE: number }

interface ChartInput {
  group: THREE.Group;
  frame: Frame;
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

function barChart({ group, frame: { W, H, BASE }, points, accent, style, valueText }: ChartInput): ChartParts {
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

function lineChart({ group, frame: { W, H, BASE }, points, accent, style, valueText }: ChartInput): ChartParts {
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

function ringChart({ group, frame: { W }, points, accent, style, valueText }: ChartInput): ChartParts {
  const n = points.length;
  const shares = ringShares(points);
  const SEGS = 160;
  // 圆环在左，图例在右；整体宽度跟随图表区域
  const cx = -W / 2 + 1.8, cy = 0.05;
  const legendX = cx + 2.2, legendW = W / 2 - legendX - 0.1;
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
    sw.position.set(legendX, y, 0);
    group.add(sw);
    const pct = total > 0 ? Math.round((p.value / total) * 100) : Math.round(100 / n);
    // 数值本身就是百分比时不再重复显示占比
    const value = valueText(p.value);
    const text = style.text(value.endsWith('%') ? `${p.label}   ${value}` : `${p.label}   ${value} · ${pct}%`, 0.32, { weight: 600 });
    text.group.scale.setScalar(Math.min(1, legendW / text.width));
    text.group.position.set(legendX + 0.3 + (text.width * text.group.scale.x) / 2, y, 0);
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

/**
 * 图表：柱状、折线或环形，2～6 个数据，带生长动画和数值。版式：
 * - full 满屏：标题在上，图表占满下方
 * - side 左图右结论：图表在左，右侧一句大字结论
 */
export const render: EffectRenderer = {
  type: 'chart',
  create(ctx, props) {
    const root = new THREE.Group();
    const { style, variant } = ctx;
    const side = variant === 'side';
    const bg = style.backdrop(19, 0.35);
    root.add(bg.object);
    root.add(new THREE.AmbientLight(0xffffff, 0.35));
    const key = new THREE.DirectionalLight(0xffffff, 2);
    key.position.set(-4, 6, 5);
    root.add(key);

    const title = style.headingBlock(String(props.title), 0.5, side ? 6.2 : SAFE_W, { maxLines: 1, align: side ? 'left' : undefined });
    const titleEl = ctx.element('title', { x: side ? SAFE.left + title.width / 2 : style.alignX(title.width), y: TITLE_Y });
    titleEl.add(title.group);
    root.add(titleEl);

    const series = seriesOf(listItems(props, 'data'));
    const points = series.length ? series : [{ label: '', value: 1 }];
    const unit = String(props.unit ?? '');
    const decimals = points.every((p) => Number.isInteger(p.value)) ? 0 : 1;
    const frame: Frame = side ? { W: 5.8, H: 2.9, BASE: -1.45 } : { W: 8.4, H: 3.0, BASE: -1.45 };
    const chartEl = ctx.element('chart', { x: side ? SAFE.left + frame.W / 2 : 0, y: -0.25 });
    root.add(chartEl);
    const build = CHARTS[String(props.chartType)] ?? barChart;
    const chart = build({ group: chartEl, frame, points, accent: ctx.accent, style, valueText: (v) => formatNumber(v, decimals) + unit });

    // 左图右结论：右侧的结论文字，上面一道主题色短线
    let note: ReturnType<LookStyle['headingBlock']> | null = null;
    let bar: ReturnType<LookStyle['accentPlane']> | null = null;
    if (side) {
      const x0 = SAFE.left + frame.W + 0.7;
      note = style.headingBlock(String(props.note ?? ''), 0.4, SAFE.right - x0, { maxLines: 4, align: 'left' });
      const noteEl = ctx.element('note', { x: x0 + note.width / 2, y: -0.1 });
      noteEl.add(note.group);
      bar = style.accentPlane(0.7, 0.05);
      bar.mesh.geometry.translate(0.35, 0, 0);
      bar.mesh.position.set(-note.width / 2, note.height / 2 + 0.35, 0);
      noteEl.add(bar.mesh);
      root.add(noteEl);
    }

    return {
      root,
      update(t) {
        const o = easeInOutCubic(seg(t, 0, 4.5));
        const cam = ctx.camera;
        cam.position.set(lerp(2.2, 0, o), lerp(-1.2, 0.1, o), lerp(12, side ? 10.2 : 10.6, o));
        cam.lookAt(0, -0.1, 0);
        bg.update(t, 0.4 * easeOutCubic(seg(t, 0, 1)));
        title.revealRise(ctx.entranceTime('title', t), 0.2, 0.05, 0.8, 0.25);
        // 数据生长是图表的内容，始终播放；换入场动画只换整体出场方式
        chart.update(t);
        if (note && bar) {
          const tn = ctx.entranceTime('note', t);
          bar.mesh.scale.x = Math.max(0.001, easeInOutCubic(seg(tn, 2.2, 0.8)));
          note.revealRise(tn, 2.4, 0.03, 0.7, 0.18);
        }
      },
      dispose: () => disposeTree(root),
    };
  },
};
