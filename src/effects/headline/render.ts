import * as THREE from 'three';
import type { EffectRenderer } from '../../engine/types';
import {
  buildDevice, contactShadow, cssColor, cutoutImage, disposeTree, easeInOutCubic, easeOutCubic, lerp, seg, studioLights,
  type TextBlock,
} from '../../engine/kit';

/** 大字的字号（世界单位）：扫光和遮罩版式两行以内，产品压字版式一行满屏 */
const TITLE_SIZE = { sweep: 1.05, mask: 1.0, product: 1.85 } as const;
/** 产品压字版式里大字退到产品后面多远 */
const BEHIND = -1.6;

type Variant = keyof typeof TITLE_SIZE;
const isVariant = (v: string): v is Variant => v in TITLE_SIZE;

/**
 * 发布会大字：一句话占满画面。版式：
 * - sweep 扫光大字：字逐个浮现，随后一道强光从左扫到右，背后的光晕跟着亮一下
 * - mask 遮罩揭示：一条主题色的光线从中间拉开，大字从线的后面升起（线以下的部分被遮住）
 * - product 产品压字：超大的字退在后面，产品（抠好的图，或者没有图时的一台 3D 手机）从下方升起压在字前面
 */
export const render: EffectRenderer = {
  type: 'headline',
  create(ctx, props) {
    const root = new THREE.Group();
    const { style } = ctx;
    const variant: Variant = isVariant(ctx.variant) ? ctx.variant : 'sweep';
    const dark = style.tone === 'dark';
    const shineColor = dark ? new THREE.Color(1, 1, 1) : style.accent.clone();

    const bg = style.backdrop(61, variant === 'product' ? 0.35 : 0.5);
    root.add(bg.object);
    const glow = style.glow(ctx.accent, 11);
    root.add(glow.mesh);

    // 文字
    const size = TITLE_SIZE[variant];
    const title = style.headingBlock(String(props.title), size, variant === 'product' ? 10.6 : 10, {
      maxLines: variant === 'product' ? 1 : 2, align: 'center',
    });
    const kicker = style.textBlock(String(props.kicker), 0.2, 8, { color: cssColor(style.accentText()), spacing: 0.35, maxLines: 1 });
    const sub = style.textBlock(String(props.subtitle), 0.24, 9, { role: 'muted', spacing: 0.12, maxLines: 1 });

    const titleY = variant === 'product' ? 0.95 : 0.15;
    const titleEl = ctx.element('title', { y: titleY, z: variant === 'product' ? BEHIND : 0 });
    titleEl.add(title.group);
    root.add(titleEl);
    const kickerEl = ctx.element('kicker', { y: variant === 'product' ? 2.65 : titleY + title.height / 2 + 0.5 });
    kickerEl.add(kicker.group);
    root.add(kickerEl);
    const subEl = ctx.element('subtitle', { y: variant === 'product' ? -2.8 : titleY - title.height / 2 - 0.6 });
    subEl.add(sub.group);
    root.add(subEl);
    glow.mesh.position.set(0, titleY, variant === 'product' ? BEHIND - 1 : -1.5);

    // 遮罩揭示：大字下面的一条光线
    const line = variant === 'mask' ? style.accentPlane(title.width + 0.8, 0.025) : null;
    if (line) {
      line.mesh.position.y = -title.height / 2 - 0.12;
      titleEl.add(line.mesh);
    }

    // 产品压字：产品
    const product = variant === 'product' ? buildProduct() : null;
    function buildProduct() {
      const el = ctx.element('product', { y: -0.4, z: 0.8 });
      root.add(el);
      const pivot = new THREE.Group();
      el.add(pivot);
      const img = ctx.images.image;
      if (img) {
        const cut = cutoutImage(img, 3.5);
        pivot.add(cut.group);
        return { pivot, cut, device: null, lights: null, shadow: null };
      }
      // 没有产品图：一台 3D 手机，背面朝前（看得到摄像头），在棚拍光下转到 3/4 角度
      const lights = studioLights(style);
      root.add(lights.group);
      const device = buildDevice('phone', undefined, { style, environment: ctx.environment });
      device.root.scale.setScalar(2.35);
      pivot.add(device.root);
      const shadow = contactShadow(2.6, 1.0, style, 0.8);
      shadow.mesh.position.y = -1.95;
      el.add(shadow.mesh);
      return { pivot, cut: null, device, lights, shadow };
    }

    const v = new THREE.Vector3();
    const s = new THREE.Vector3();
    /** 遮罩：每行字的底边（世界坐标）以下不显示 */
    const maskLines = (block: TextBlock) => {
      for (const l of block.lines) {
        l.group.updateWorldMatrix(true, false);
        l.group.getWorldPosition(v);
        l.group.getWorldScale(s);
        l.mask(v.y - size * 0.62 * s.y, 0.01);
      }
    };

    return {
      root,
      update(t) {
        const cam = ctx.camera;
        // 镜头：极慢地推近，大字有压迫感又不晃
        const push = easeInOutCubic(seg(t, 0, 6));
        cam.position.set(0, lerp(0.25, 0.05, push), lerp(11.4, 10.4, push));
        cam.lookAt(0, 0, 0);
        bg.update(t, (variant === 'product' ? 0.35 : 0.5) * easeOutCubic(seg(t, 0, 1.4)));

        const tk = ctx.entranceTime('kicker', t);
        kicker.revealRise(tk, 0.3, 0.03, 0.7, 0.12);
        const tt = ctx.entranceTime('title', t);
        if (variant === 'mask') {
          const lk = easeInOutCubic(seg(tt, 0.3, 0.9));
          line!.mesh.scale.x = Math.max(0.001, lk);
          line!.mat.opacity = lk;
          title.revealRise(tt, 0.9, 0.035, 0.9, size * 1.15);
          maskLines(title);
        } else {
          title.revealRise(tt, 0.6, variant === 'product' ? 0.08 : 0.06, 1.0, size * 0.18);
        }
        // 扫光：扫光版式是主角（强），其他版式是点缀
        const sw = seg(tt, variant === 'sweep' ? 1.9 : 2.4, variant === 'sweep' ? 1.5 : 1.2);
        const strength = (variant === 'sweep' ? 1.15 : 0.6) * (dark ? 1 : 0.6);
        title.shine(lerp(-7, 7, easeInOutCubic(sw)), sw > 0 && sw < 1 ? strength : 0, shineColor);
        const flash = variant === 'sweep' ? Math.sin(Math.PI * sw) : 0;
        glow.mat.opacity = (dark ? 0.28 : 0.14) * easeInOutCubic(seg(t, 0.4, 1.6)) + (dark ? 0.25 : 0.1) * flash;
        glow.mesh.scale.set(lerp(0.8, 1.4, easeOutCubic(seg(t, 0.4, 2))), 0.55, 1);

        sub.setOpacity(easeOutCubic(seg(ctx.entranceTime('subtitle', t), 2.2, 1.0)));

        if (product) {
          const tp = ctx.entranceTime('product', t);
          const k = easeOutCubic(seg(tp, 1.0, 1.8));
          product.pivot.position.y = lerp(-2.4, 0, k) + Math.sin(t * 0.8) * 0.03 * k;
          product.pivot.visible = tp > 1.0;
          if (product.cut) {
            product.cut.setOpacity(easeOutCubic(seg(tp, 1.0, 0.8)));
            const ps = seg(tp, 2.9, 1.2);
            product.cut.shine(lerp(-3, 3, ps), ps > 0 && ps < 1 ? (dark ? 0.7 : 0.35) : 0, shineColor);
          } else {
            product.lights!.setLevel(lerp(0.3, 1, easeInOutCubic(seg(tp, 1.0, 1.6))));
            product.pivot.rotation.y = lerp(Math.PI + 1.4, Math.PI - 0.45, k);
            product.shadow!.mat.opacity = k;
          }
        }
      },
      dispose: () => disposeTree(root),
    };
  },
};
