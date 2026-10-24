import * as THREE from 'three';
import type { EffectRenderer } from '../../engine/types';
import { disposeTree, easeOutCubic, seg } from '../../engine/kit';

/**
 * 空白页：只画风格自带的背景装饰（疏一点，不和用户的内容抢），镜头停在标准机位，
 * 所以编辑时看到的位置就是放映、导出时的位置。用户想要运镜时在属性面板里选。
 */
export const render: EffectRenderer = {
  type: 'blank',
  create(ctx) {
    const root = new THREE.Group();
    const bg = ctx.style.backdrop(23, 0.7);
    root.add(bg.object);
    return {
      root,
      update(t) {
        ctx.camera.position.set(0, 0, 10);
        ctx.camera.lookAt(0, 0, 0);
        bg.update(t, easeOutCubic(seg(t, 0, 1.2)));
      },
      dispose: () => disposeTree(root),
    };
  },
};
