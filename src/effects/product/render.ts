import * as THREE from 'three';
import type { EffectRenderer } from '../../engine/types';
import {
  SAFE, contactShadow, heroText, disposeTree, easeInOutCubic, easeOutCubic, lerp, meterExposure, seg, studioLights,
} from '../../engine/kit';
import { fitModel, placeholderSpeaker } from './placeholder';

/** 转台慢转的角速度（弧度/秒）：一圈约 18 秒，看得清每个面又不显得慢吞吞 */
const SPIN_SPEED = 0.35;

/**
 * 3D 产品：产品转着从下方升起，落到地面上（接触阴影跟着变实），灯光从暗到亮、背后亮起主题色的光；
 * 之后在转台上慢慢转动，或者停在 3/4 侧面。镜头从低处仰拍推到平视。版式：
 * - center 居中：标题、说明在上，产品在下
 * - left / right：产品占一侧，标题和说明在另一侧
 */
export const render: EffectRenderer = {
  type: 'product',
  create(ctx, props) {
    const root = new THREE.Group();
    const { style, variant } = ctx;
    const dark = style.tone === 'dark';
    const side = variant === 'left' ? -1 : variant === 'right' ? 1 : 0;
    const spin = props.spin !== 'still';

    const bg = style.backdrop(53, 0.4);
    root.add(bg.object);

    // 产品：上传的模型或示意音箱，摆进固定大小的框，底面落在地面上；按产品颜色测光定灯光亮度
    const maxW = side ? 3.8 : 4.2, maxH = side ? 3.9 : 3.6;
    const model = ctx.models.model ?? placeholderSpeaker(style, ctx.environment);
    const envIntensity = dark ? 0.75 : 1;
    const exposure = meterExposure(model, style, envIntensity);
    const fitted = fitModel(model, maxW, maxH, ctx.environment, envIntensity * exposure);
    const lights = studioLights(style, { exposure });
    root.add(lights.group);
    const floorY = side ? -2.35 : -2.6;
    const at = { x: side ? side * (SAFE.right - 0.4 - Math.min(maxW, Math.max(fitted.w, 2)) / 2) : 0, y: floorY + fitted.h / 2 };
    const el = ctx.element('product', at);
    root.add(el);
    const pivot = new THREE.Group();
    el.add(pivot);
    const turn = new THREE.Group();
    turn.position.y = -fitted.h / 2;
    turn.add(fitted.object);
    pivot.add(turn);
    const shadow = contactShadow(Math.max(fitted.w, 1) * 1.7, Math.max(fitted.w, 1) * 1.1, style);
    shadow.mesh.position.y = -fitted.h / 2 + 0.005;
    el.add(shadow.mesh);

    const glow = style.glow(ctx.accent, 8);
    glow.mesh.position.set(at.x, at.y + 0.4, -3);
    root.add(glow.mesh);

    // 文字：一侧版式里，文字占掉产品框以外的宽度
    const text = heroText(ctx, style, props, {
      parent: root,
      placement: side === -1 ? 'right' : side === 1 ? 'left' : 'top',
      sideWidth: SAFE.right - SAFE.left - maxW - 1.0,
    });
    // 停住时的朝向：3/4 侧面（两侧版式朝向文字）
    const restYaw = side ? -side * 0.5 : -0.55;

    return {
      root,
      update(t) {
        const orbit = easeInOutCubic(seg(t, 0, 4.5));
        const ang = lerp(side ? side * 0.35 : 0.4, 0, orbit);
        const dist = lerp(12.5, 10.4, orbit);
        const cam = ctx.camera;
        cam.position.set(Math.sin(ang) * dist, lerp(-0.8, 0.35, orbit), Math.cos(ang) * dist);
        cam.lookAt(0, 0, 0);

        bg.update(t, 0.4 * easeOutCubic(seg(t, 0, 1.4)));
        lights.setLevel(lerp(dark ? 0.1 : 0.55, 1, easeInOutCubic(seg(t, 0.3, 2.0))));
        glow.mat.opacity = (dark ? 0.4 : 0.2) * easeInOutCubic(seg(t, 1.2, 1.8));
        glow.mesh.scale.set(lerp(0.6, 1.2, easeOutCubic(seg(t, 1.2, 2))), 0.85, 1);

        // 入场：转着升起，最后 1 秒减速落定；之后转台慢转（从落定的角度接着转，不会跳）
        const tp = ctx.entranceTime('product', t);
        const k = easeOutCubic(seg(tp, 0.2, 2.4));
        pivot.position.y = lerp(-2.2, 0, k);
        pivot.visible = tp > 0.2;
        const settled = Math.max(0, tp - 2.6);
        turn.rotation.y = restYaw - (1 - k) * Math.PI * 1.2 + (spin ? settled * SPIN_SPEED : 0);
        shadow.mat.opacity = Math.pow(k, 3);

        text.update(t, 1.8);
      },
      dispose: () => disposeTree(root),
    };
  },
};
