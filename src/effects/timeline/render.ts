import * as THREE from 'three';
import type { EffectRenderer } from '../../engine/types';
import { listItems } from '../../core/effects/types';
import {
  seg, lerp, easeOutCubic, easeOutBack, easeInOutCubic, disposeTree, excludeFromBounds, SAFE, SAFE_W, TITLE_Y, rowCenters,
} from '../../engine/kit';

/** 光线划过的时间段：节点在光线到达时亮起 */
const SWEEP_START = 0.8;
const SWEEP_DUR = 2.4;

/**
 * 时间线：3～6 个里程碑，一道光划过主线，节点依次亮起。版式：
 * - line 横线：时间在线上方，事件在线下方
 * - zigzag 上下交错：节点交替排在线的上下方，每个节点有更宽的说明，适合 5～6 个节点
 * - vertical 竖排：标题在左，主线竖着从上往下，时间和事件排在右侧
 */
export const render: EffectRenderer = {
  type: 'timeline',
  create(ctx, props) {
    const root = new THREE.Group();
    const { style, variant } = ctx;
    const vertical = variant === 'vertical', zigzag = variant === 'zigzag';
    const items = listItems(props, 'milestones').map((it) => ({ date: String(it.date ?? ''), text: String(it.text ?? '') }));
    const n = items.length;
    const bg = style.backdrop(33, 0.4);
    root.add(bg.object);

    const title = vertical
      ? style.headingBlock(String(props.title), 0.66, 3.6, { maxLines: 3, align: 'left' })
      : style.headingBlock(String(props.title), 0.5, SAFE_W, { maxLines: 1 });
    const titleEl = ctx.element('title', vertical ? { x: SAFE.left + title.width / 2, y: 0.1 } : { x: style.alignX(title.width), y: TITLE_Y });
    titleEl.add(title.group);
    root.add(titleEl);

    // 主线：一条细长的发光条，从起点伸长（不是元素，是背景装饰）
    const lineX = vertical ? -0.6 : 0;
    const lineY = zigzag ? -0.35 : -0.2;
    const from = vertical ? 2.45 : SAFE.left - 0.1;
    const to = vertical ? -2.55 : SAFE.right + 0.1;
    const lineLen = Math.abs(to - from);
    const lineGeo = new THREE.PlaneGeometry(1, 1);
    if (vertical) lineGeo.translate(0, -0.5, 0); else lineGeo.translate(0.5, 0, 0);
    const lineMat = new THREE.MeshBasicMaterial({ color: ctx.accent, transparent: true, blending: style.blending });
    const line = new THREE.Mesh(lineGeo, lineMat);
    line.position.set(vertical ? lineX : from, vertical ? from : lineY, 0);
    root.add(line);
    const head = style.glow(ctx.accent.clone().lerp(new THREE.Color(1, 1, 1), 0.5), 1.4);
    root.add(head.mesh);

    // 节点位置：横向均分，竖排从上到下均分
    const slot = vertical ? Math.min(1.25, 4.6 / n) : SAFE_W / n;
    const pos = vertical
      ? rowCenters(n, slot, 0, -0.05).map((y) => -y).map((y) => ({ x: lineX, y }))
      : rowCenters(n, slot, 0, 0).map((x) => ({ x, y: lineY }));
    const arriveAt = (i: number) => SWEEP_START + ((vertical ? from - pos[i].y : pos[i].x - from) / lineLen) * SWEEP_DUR;

    // 节点：圆点 + 时间 + 事件，锚点在圆点
    const nodes = items.map((it, i) => {
      const el = ctx.element('m' + (i + 1), pos[i]);
      root.add(el);
      const dotMat = new THREE.MeshBasicMaterial({ color: style.additive ? 0xffffff : ctx.accent, transparent: true });
      const dot = new THREE.Mesh(new THREE.CircleGeometry(0.12, 32), dotMat);
      el.add(dot);
      const halo = style.glow(ctx.accent, 1.6);
      el.add(excludeFromBounds(halo.mesh));
      const up = zigzag ? i % 2 === 0 : true;
      const labelW = vertical ? 4.4 : zigzag ? Math.min(3.4, slot * 1.75) : slot * 0.92;
      const sc = vertical ? Math.min(1, slot / 1.1) : zigzag ? 0.85 : Math.min(1, slot / 2.4);
      const date = style.textBlock(it.date, 0.6 * sc, vertical ? 1.9 : labelW, { display: true, weight: 800, role: 'accent', maxLines: 1, align: vertical ? 'left' : 'center' });
      const text = style.textBlock(it.text, 0.32 * Math.max(0.85, sc), vertical ? 3.2 : labelW, { weight: 500, spacing: 0.02, maxLines: 2, align: vertical ? 'left' : 'center' });
      // 上下交错：从圆点伸出一根细竖线连到文字
      let stem: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial } | null = null;
      if (vertical) {
        date.group.position.set(0.4 + date.width / 2, 0, 0);
        text.group.position.set(2.45 + text.width / 2, 0, 0);
      } else if (zigzag) {
        const dir = up ? 1 : -1, near = 0.95;
        stem = style.accentPlane(0.012, 0.75, { opacity: 0.6 });
        stem.mesh.position.set(0, dir * 0.48, -0.01);
        el.add(excludeFromBounds(stem.mesh));
        // 上方：事件贴着竖线，时间在最上面；下方：时间贴着竖线，事件在最下面
        if (up) {
          text.group.position.set(0, near + text.height / 2, 0);
          date.group.position.set(0, near + text.height + 0.12 + date.height / 2, 0);
        } else {
          date.group.position.set(0, -(near + date.height / 2), 0);
          text.group.position.set(0, -(near + date.height + 0.12 + text.height / 2), 0);
        }
      } else {
        date.group.position.set(0, 0.72, 0);
        text.group.position.set(0, -0.62 - (text.height - 0.32) / 2, 0);
      }
      el.add(date.group, text.group);
      return { dot, dotMat, halo, date, text, stem, at: arriveAt(i) };
    });

    return {
      root,
      update(t) {
        const o = easeInOutCubic(seg(t, 0, 5));
        const cam = ctx.camera;
        if (vertical) cam.position.set(lerp(0.8, 0, o), lerp(2.2, 0, o), lerp(11.5, 10, o));
        else cam.position.set(lerp(-3, 0.2, o), lerp(1.2, 0.2, o), lerp(11.5, 10.4, o));
        cam.lookAt(vertical ? 0 : lerp(-1.5, 0, o), vertical ? lerp(0.8, 0, o) : 0, 0);
        bg.update(t, 0.4 * easeOutCubic(seg(t, 0, 1)));

        title.revealRise(ctx.entranceTime('title', t), 0.2, 0.05, 0.8, 0.25);

        const k = easeInOutCubic(seg(t, SWEEP_START, SWEEP_DUR));
        const len = Math.max(0.001, lineLen * k);
        if (vertical) {
          line.scale.set(0.035, len, 1);
          head.mesh.position.set(lineX, from - lineLen * k, 0.01);
        } else {
          line.scale.set(len, 0.035, 1);
          head.mesh.position.set(from + lineLen * k, lineY, 0.01);
        }
        lineMat.opacity = 0.85;
        head.mat.opacity = k > 0 && k < 1 ? 0.9 : 0.9 * Math.max(0, 1 - seg(t, SWEEP_START + SWEEP_DUR, 0.6));

        nodes.forEach((nd, i) => {
          const te = ctx.entranceTime('m' + (i + 1), t);
          const p = seg(te, nd.at, 0.6);
          nd.dot.scale.setScalar(Math.max(0.001, p > 0 ? easeOutBack(p) : 0));
          nd.dotMat.opacity = Math.min(1, p * 2);
          nd.halo.mat.opacity = 0.35 * easeOutCubic(p) * (0.85 + 0.15 * Math.sin(t * 2 + i));
          if (nd.stem) nd.stem.mesh.scale.y = Math.max(0.001, easeOutCubic(seg(te, nd.at + 0.05, 0.5)));
          nd.date.revealRise(te, nd.at + 0.1, 0.05, 0.6, 0.25);
          const q = easeOutCubic(seg(te, nd.at + 0.35, 0.7));
          nd.text.setOpacity(q);
        });
      },
      dispose: () => disposeTree(root),
    };
  },
};
