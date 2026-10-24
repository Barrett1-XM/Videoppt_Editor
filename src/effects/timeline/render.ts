import * as THREE from 'three';
import type { EffectRenderer } from '../../engine/types';
import { seg, lerp, easeOutCubic, easeOutBack, easeInOutCubic, disposeTree, excludeFromBounds } from '../../engine/kit';

/** 四个节点的横向位置（舞台单位） */
const XS = [-4.2, -1.4, 1.4, 4.2];
const LINE_Y = -0.2;
/** 光线划过的时间段：节点 i 在光线到达时亮起 */
const SWEEP_START = 0.8;
const SWEEP_DUR = 2.4;
const arriveAt = (x: number) => SWEEP_START + ((x - XS[0] + 1) / (XS[3] - XS[0] + 2)) * SWEEP_DUR;

/** 时间线：一道光从左向右划过，四个里程碑依次亮起 */
export const render: EffectRenderer = {
  type: 'timeline',
  create(ctx, props) {
    const root = new THREE.Group();
    const { style } = ctx;
    const bg = style.backdrop(33, 0.4);
    root.add(bg.object);

    const title = style.heading(String(props.title), 0.5);
    const titleFit = Math.min(1, 9 / title.width);
    title.group.scale.setScalar(titleFit);
    const titleEl = ctx.element('title', { x: style.alignX(title.width * titleFit), y: 2.3 });
    titleEl.add(title.group);
    root.add(titleEl);

    // 主线：一条细长的发光条，从左向右伸长（不是元素，是背景装饰）
    const lineW = XS[3] - XS[0] + 2;
    const lineGeo = new THREE.PlaneGeometry(1, 0.035);
    lineGeo.translate(0.5, 0, 0); // 左端在原点，向右伸长
    const lineMat = new THREE.MeshBasicMaterial({ color: ctx.accent, transparent: true, blending: style.blending });
    const line = new THREE.Mesh(lineGeo, lineMat);
    line.position.set(XS[0] - 1, LINE_Y, 0);
    root.add(line);
    const head = style.glow(ctx.accent.clone().lerp(new THREE.Color(1, 1, 1), 0.5), 1.4);
    root.add(head.mesh);

    // 节点：圆点 + 时间（上方）+ 事件（下方），锚点在圆点
    const nodes = XS.map((x, i) => {
      const n = i + 1;
      const el = ctx.element('m' + n, { x, y: LINE_Y });
      root.add(el);
      const dotMat = new THREE.MeshBasicMaterial({ color: style.additive ? 0xffffff : ctx.accent, transparent: true });
      const dot = new THREE.Mesh(new THREE.CircleGeometry(0.12, 32), dotMat);
      el.add(dot);
      const halo = style.glow(ctx.accent, 1.6);
      el.add(excludeFromBounds(halo.mesh));
      const date = style.text(String(props['date' + n] ?? ''), 0.6, { display: true, weight: 800, role: 'accent' });
      date.group.scale.setScalar(Math.min(1, 2.4 / date.width));
      date.group.position.y = 0.72;
      el.add(date.group);
      const text = style.text(String(props['text' + n] ?? ''), 0.32, { weight: 500, spacing: 0.04 });
      text.group.scale.setScalar(Math.min(1, 2.5 / text.width));
      text.group.position.y = -0.68;
      el.add(text.group);
      return { dot, dotMat, halo, date, text, at: arriveAt(x) };
    });

    return {
      root,
      update(t) {
        const o = easeInOutCubic(seg(t, 0, 5));
        const cam = ctx.camera;
        cam.position.set(lerp(-3, 0.2, o), lerp(1.2, 0.2, o), lerp(11.5, 10.4, o));
        cam.lookAt(lerp(-1.5, 0, o), 0, 0);
        bg.update(t, 0.4 * easeOutCubic(seg(t, 0, 1)));

        title.revealRise(ctx.entranceTime('title', t), 0.2, 0.05, 0.8, 0.25);

        const k = easeInOutCubic(seg(t, SWEEP_START, SWEEP_DUR));
        line.scale.x = Math.max(0.001, lineW * k);
        lineMat.opacity = 0.85;
        head.mesh.position.set(XS[0] - 1 + lineW * k, LINE_Y, 0.01);
        head.mat.opacity = k > 0 && k < 1 ? 0.9 : 0.9 * Math.max(0, 1 - seg(t, SWEEP_START + SWEEP_DUR, 0.6));

        nodes.forEach((nd, i) => {
          const te = ctx.entranceTime('m' + (i + 1), t);
          const p = seg(te, nd.at, 0.6);
          nd.dot.scale.setScalar(Math.max(0.001, p > 0 ? easeOutBack(p) : 0));
          nd.dotMat.opacity = Math.min(1, p * 2);
          nd.halo.mat.opacity = 0.35 * easeOutCubic(p) * (0.85 + 0.15 * Math.sin(t * 2 + i));
          nd.date.revealRise(te, nd.at + 0.1, 0.05, 0.6, 0.25);
          const q = easeOutCubic(seg(te, nd.at + 0.35, 0.7));
          nd.text.setOpacity(q);
          nd.text.group.position.y = lerp(-0.95, -0.68, q);
        });
      },
      dispose: () => disposeTree(root),
    };
  },
};
