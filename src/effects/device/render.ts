import * as THREE from 'three';
import type { EffectRenderer } from '../../engine/types';
import {
  SAFE, buildDevice, contactShadow, disposeTree, easeInOutCubic, easeOutCubic, heroText, lerp, seg, studioLights,
  type Device, type DeviceFinish, type DeviceKind,
} from '../../engine/kit';

/** 每种设备在不同版式里的大小（缩放倍数）和最后停住时的角度 */
const LAYOUT: Record<DeviceKind, { center: number; side: number; pitch: number; centerY: number }> = {
  phone: { center: 2.75, side: 2.9, pitch: 0, centerY: -0.72 },
  tablet: { center: 2.05, side: 1.9, pitch: 0.06, centerY: -0.75 },
  laptop: { center: 1.5, side: 1.42, pitch: 0.22, centerY: -0.5 },
};

const isKind = (v: unknown): v is DeviceKind => v === 'phone' || v === 'tablet' || v === 'laptop';

interface Placed {
  device: Device;
  /** 动画作用在 pivot 上（element 本身是用户布局的地盘） */
  pivot: THREE.Group;
  scale: number;
  yaw: number;
  pitch: number;
  shadow: ReturnType<typeof contactShadow>;
}

/**
 * 设备样机：设备从下方旋转升起，停在略带侧角的位置（看得出厚度）；笔记本先合着、升起后打开屏幕，
 * 屏幕亮起，一道反光扫过玻璃。灯光从暗到亮，镜头从侧上方环绕到正面。版式：
 * - center 居中：标题、说明在上，设备在下
 * - left / right：设备占一侧，标题和说明在另一侧
 * - duo 电脑加手机：笔记本在左后，手机在右前，标题在上
 */
export const render: EffectRenderer = {
  type: 'device',
  create(ctx, props) {
    const root = new THREE.Group();
    const { style, variant } = ctx;
    const dark = style.tone === 'dark';
    const side = variant === 'left' ? -1 : variant === 'right' ? 1 : 0;
    const duo = variant === 'duo';
    const kind: DeviceKind = duo ? 'laptop' : isKind(props.device) ? props.device : 'phone';
    const finish: DeviceFinish = props.finish === 'silver' ? 'silver' : 'graphite';
    const opts = { style, environment: ctx.environment, finish };

    const bg = style.backdrop(37, 0.45);
    root.add(bg.object);
    const lights = studioLights(style);
    root.add(lights.group);

    /** 放一台设备：anchor 是元素锚点（设备中心），返回动画需要的部件 */
    const place = (key: string, d: Device, scale: number, at: { x: number; y: number; z?: number }, yaw: number, pitch: number): Placed => {
      const el = ctx.element(key, at);
      root.add(el);
      const pivot = new THREE.Group();
      el.add(pivot);
      d.root.scale.setScalar(scale);
      // 笔记本的原点在底座底面，往下挪半个高度，让元素中心落在整台电脑中间
      if (d.kind === 'laptop') d.root.position.y = (-d.size.h / 2) * scale;
      pivot.add(d.root);
      const shadowW = (d.kind === 'laptop' ? d.size.w * 1.15 : d.size.w * 1.6) * scale;
      const shadowD = (d.kind === 'laptop' ? d.size.d * 0.9 : d.size.d * 6 + 0.25) * scale;
      const shadow = contactShadow(shadowW, shadowD, style, d.kind === 'laptop' ? 1 : 0.7);
      shadow.mesh.position.y = (-d.size.h / 2) * scale - (d.kind === 'laptop' ? 0.01 : 0.28);
      el.add(shadow.mesh);
      return { device: d, pivot, scale, yaw, pitch, shadow };
    };

    const placed: Placed[] = [];
    let textAt: 'top' | 'left' | 'right';
    if (duo) {
      const laptop = buildDevice('laptop', ctx.images.screen, opts);
      placed.push(place('device', laptop, 1.4, { x: -0.85, y: -0.6 }, -0.12, LAYOUT.laptop.pitch));
      const phone = buildDevice('phone', ctx.images.screen2, opts);
      placed.push(place('phone', phone, 2.0, { x: 2.75, y: -1.15, z: 1.1 }, -0.34, 0));
      textAt = 'top';
    } else {
      const d = buildDevice(kind, ctx.images.screen, opts);
      const L = LAYOUT[kind];
      const scale = side ? L.side : L.center;
      const w = d.size.w * scale;
      const x = side ? side * (SAFE.right - 0.35 - w / 2) : kind === 'laptop' ? -0.2 : 0;
      const y = side ? -0.05 : L.centerY;
      // 停住时侧过一点，看得出机身厚度；两侧版式朝向文字那边
      const yaw = side ? -side * 0.38 : kind === 'laptop' ? -0.14 : -0.3;
      placed.push(place('device', d, scale, { x, y }, yaw, L.pitch));
      textAt = side === -1 ? 'right' : side === 1 ? 'left' : 'top';
    }

    // 文字：一侧版式里，文字占掉设备以外的宽度
    const text = heroText(ctx, style, props, {
      parent: root,
      placement: textAt,
      sideWidth: SAFE.right - SAFE.left - placed[0].device.size.w * placed[0].scale - 1.2,
    });

    const glow = style.glow(ctx.accent, 9);
    glow.mesh.position.set(placed[0].pivot.parent!.position.x, placed[0].pivot.parent!.position.y + 0.3, -3);
    root.add(glow.mesh);

    return {
      root,
      update(t) {
        // 镜头：从侧上方环绕到正面，最后停住（只留极轻的呼吸）
        const orbit = easeInOutCubic(seg(t, 0, 4.5));
        const ang = lerp(side ? side * 0.4 : 0.5, 0, orbit) + Math.sin(t * 0.3) * 0.015 * orbit;
        const dist = lerp(13, 10.4, orbit);
        const cam = ctx.camera;
        cam.position.set(Math.sin(ang) * dist, lerp(1.6, 0.3, orbit), Math.cos(ang) * dist);
        cam.lookAt(0, 0, 0);

        bg.update(t, 0.45 * easeOutCubic(seg(t, 0, 1.4)));
        lights.setLevel(lerp(dark ? 0.15 : 0.6, 1, easeInOutCubic(seg(t, 0.2, 1.8))));
        glow.mat.opacity = (dark ? 0.32 : 0.18) * easeInOutCubic(seg(t, 1.0, 1.8));

        placed.forEach((p, i) => {
          const key = i === 0 ? 'device' : 'phone';
          const tp = ctx.entranceTime(key, t);
          const start = i === 0 ? 0.2 : 1.0;
          const k = easeOutCubic(seg(tp, start, 2.0));
          p.pivot.position.y = lerp(-1.6, 0, k) + Math.sin(t * 0.8 + i) * 0.03 * k;
          p.pivot.position.z = lerp(-2.5, 0, k);
          p.pivot.rotation.y = lerp(p.yaw + (i === 0 ? 1.1 : -0.9), p.yaw, k);
          p.pivot.rotation.x = lerp(p.pitch + 0.25, p.pitch, k);
          p.pivot.visible = tp > start;
          p.shadow.mat.opacity = k;
          // 笔记本升起后打开，屏幕亮起；手机、平板升到一半屏幕亮起
          const d = p.device;
          if (d.kind === 'laptop') {
            d.setOpen(easeInOutCubic(seg(tp, start + 0.9, 1.4)));
            d.setScreen(easeOutCubic(seg(tp, start + 1.9, 0.6)));
          } else d.setScreen(easeOutCubic(seg(tp, start + 1.0, 0.7)));
          const g = seg(t, 2.8 + i * 0.35, 1.4);
          d.glare(lerp(-0.25, 1.25, easeInOutCubic(g)), g > 0 && g < 1 ? 1 : 0);
        });

        text.update(t, 1.6);
      },
      dispose: () => disposeTree(root),
    };
  },
};
