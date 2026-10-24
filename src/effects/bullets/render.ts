import * as THREE from 'three';
import type { EffectRenderer } from '../../engine/types';
import type { LookStyle } from '../../engine/look';
import { seg, lerp, easeOutCubic, easeInOutCubic, disposeTree, canvasTexture, wrapText } from '../../engine/kit';

/** 投影留白（像素） */
const PAD = 28;

/** 竖卡：序号 + 标题 + 描述，从上往下排 */
function cardCanvas(index: number, head: string, desc: string, style: LookStyle) {
  const W = 720 + PAD * 2, H = 820 + PAD * 2;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d')!;
  style.paintSurface(g, W, H, { radius: 48, pad: PAD, bar: 'top' });
  const box = style.surfaceInset(W, H, PAD);
  const x = box.x + 64;

  g.fillStyle = style.css('accent');
  g.font = style.font('display', 120, 800);
  g.textBaseline = 'top';
  g.fillText(String(index + 1).padStart(2, '0'), x, box.y + 70);

  g.fillStyle = style.def.text.heading[0];
  g.font = style.font('heading', 76, 700);
  const heads = wrapText(g, head, box.w - 128).slice(0, 2);
  heads.forEach((l, i) => g.fillText(l, x, box.y + 270 + i * 92));

  g.fillStyle = style.textColor('body');
  g.font = style.font('body', 48);
  const top = box.y + 270 + heads.length * 92 + 36;
  wrapText(g, desc, box.w - 128).slice(0, 6).forEach((l, i) => g.fillText(l, x, top + i * 68));
  return c;
}

/** 横条：左边序号，中间标题，右边描述 */
function rowCanvas(index: number, head: string, desc: string, style: LookStyle) {
  const W = 1960 + PAD * 2, H = 260 + PAD * 2;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d')!;
  style.paintSurface(g, W, H, { radius: 28, pad: PAD, bar: 'left' });
  const box = style.surfaceInset(W, H, PAD);
  const mid = box.y + box.h / 2;
  g.textBaseline = 'middle';

  g.fillStyle = style.css('accent');
  g.font = style.font('display', 110, 800);
  g.fillText(String(index + 1).padStart(2, '0'), box.x + 70, mid);

  g.fillStyle = style.def.text.heading[0];
  g.font = style.font('heading', 72, 700);
  const heads = wrapText(g, head, 600).slice(0, 2);
  heads.forEach((l, i) => g.fillText(l, box.x + 300, mid + (i - (heads.length - 1) / 2) * 86));

  g.fillStyle = style.textColor('body');
  g.font = style.font('body', 46);
  const lines = wrapText(g, desc, box.w - 1000).slice(0, 3);
  lines.forEach((l, i) => g.fillText(l, box.x + 960, mid + (i - (lines.length - 1) / 2) * 62));
  return c;
}

/** 要点三连：三张卡片依次从纵深飞入（竖卡），或三行横条依次滑入（横条），由画面风格决定 */
export const render: EffectRenderer = {
  type: 'bullets',
  create(ctx, props) {
    const root = new THREE.Group();
    const { style } = ctx;
    const rows = style.def.bullets === 'rows';
    const bg = style.backdrop(55, 0.5);
    root.add(bg.object);

    const title = style.heading(String(props.title), 0.5);
    const titleFit = Math.min(1, 9 / title.width);
    title.group.scale.setScalar(titleFit);
    const titleEl = ctx.element('title', { x: style.alignX(title.width * titleFit), y: 2.3 });
    titleEl.add(title.group);
    root.add(titleEl);

    // 每张卡片是一个元素，锚点在它摆正后的位置；飞入动画写成相对锚点的偏移
    const cards = [0, 1, 2].map((i) => {
      const head = String(props['h' + (i + 1)] ?? ''), desc = String(props['d' + (i + 1)] ?? '');
      const canvas = rows ? rowCanvas(i, head, desc, style) : cardCanvas(i, head, desc, style);
      const mat = new THREE.MeshBasicMaterial({ map: canvasTexture(canvas), transparent: true, depthWrite: false, side: THREE.DoubleSide });
      // 贴图含投影留白，平面按像素比例放大，让卡片本身的大小不变
      const cw = rows ? 9.8 : 2.6;
      const ch = cw * ((canvas.height - PAD * 2) / (canvas.width - PAD * 2));
      const m = new THREE.Mesh(new THREE.PlaneGeometry(cw * (canvas.width / (canvas.width - PAD * 2)), ch * (canvas.height / (canvas.height - PAD * 2))), mat);
      const x = rows ? 0 : (i - 1) * (cw + 0.35);
      const y = rows ? 1.0 - i * 1.48 : -0.35;
      const el = ctx.element('card' + (i + 1), { x, y });
      el.add(m);
      root.add(el);
      return { m, mat, x };
    });

    return {
      root,
      update(t) {
        const o = easeInOutCubic(seg(t, 0, 4));
        const cam = ctx.camera;
        cam.position.set(lerp(1.5, 0, o), lerp(-0.6, 0, o), lerp(12, 10.6, o));
        cam.lookAt(0, -0.2, 0);
        bg.update(t, 0.5 * easeOutCubic(seg(t, 0, 1)));

        title.revealRise(ctx.entranceTime('title', t), 0.2, 0.05, 0.8, 0.25);
        cards.forEach(({ m, mat, x }, i) => {
          const te = ctx.entranceTime('card' + (i + 1), t);
          const start = 0.7 + i * 0.35;
          const k = easeOutCubic(seg(te, start, 1.3));
          if (rows) {
            m.position.set(lerp(2.4, 0, k), 0, lerp(-1.5, 0, k));
            m.rotation.set(0, lerp(-0.25, 0, k), 0);
          } else {
            m.position.set(lerp(x * 0.6, 0, k), Math.sin(t * 0.8 + i * 1.7) * 0.04 * k, lerp(-8, 0, k));
            m.rotation.set(lerp(0.5, 0, k), lerp(-0.9, 0, k), 0);
          }
          mat.opacity = easeOutCubic(seg(te, start, 0.6));
        });
      },
      dispose: () => disposeTree(root),
    };
  },
};
