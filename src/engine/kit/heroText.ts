import * as THREE from 'three';
import { SAFE, TITLE_Y } from './compose';
import { easeInOutCubic, easeOutCubic, seg } from './easing';
import type { TextBlock } from './text';
import type { LookStyle } from '../look';
import type { EffectContext } from '../types';

/**
 * 产品页的标题和说明：产品居中时在上方居中，产品在一侧时在另一侧左对齐（上面一小段主题色短线）。
 * 设备样机、3D 产品这类"产品是主角"的页面共用，保证两种页面的文字位置、字号、动画节奏一致。
 */
export type HeroTextPlacement = 'top' | 'left' | 'right';

export interface HeroTextOptions {
  /** 文字元素加到哪里（效果的 root） */
  parent: THREE.Object3D;
  placement: HeroTextPlacement;
  /** 文字在一侧时可用的宽度（另一侧被产品占着）；在上方时固定 9 */
  sideWidth: number;
}

export interface HeroText {
  title: TextBlock;
  /**
   * 文字动画：标题在 start 秒逐字升起，短线先于标题拉开，随后一道光扫过标题，说明在标题之后淡入。
   * title、subtitle 各自取元素的入场时间，用户在动画面板里调过的延迟也生效。
   */
  update(t: number, start: number): void;
}

export function heroText(ctx: EffectContext, style: LookStyle, props: Readonly<Record<string, unknown>>, o: HeroTextOptions): HeroText {
  const top = o.placement === 'top';
  const dark = style.tone === 'dark';
  const textW = top ? 9 : o.sideWidth;
  const title = style.headingBlock(String(props.title), top ? 0.5 : 0.56, textW, { maxLines: top ? 1 : 2, align: top ? 'center' : 'left' });
  const subLine = top ? style.textBlock(String(props.subtitle), 0.22, 9, { role: 'muted', spacing: 0.12, maxLines: 1 }) : null;
  const subPara = top ? null : style.paragraph(String(props.subtitle), 0.22, textW, { role: 'muted', maxLines: 3 });
  const subW = subLine ? subLine.width : subPara!.width;
  const subH = subLine ? subLine.height : subPara!.height;

  let titleAt: { x: number; y: number };
  let subAt: { x: number; y: number };
  if (top) {
    titleAt = { x: 0, y: TITLE_Y };
    subAt = { x: 0, y: TITLE_Y - title.height / 2 - 0.42 };
  } else {
    // 标题和说明作为一个整体在画面中线上垂直居中
    const left = o.placement === 'right' ? SAFE.right - textW : SAFE.left;
    const blockH = title.height + 0.4 + subH;
    titleAt = { x: left + title.width / 2, y: blockH / 2 - title.height / 2 };
    subAt = { x: left + subW / 2, y: titleAt.y - title.height / 2 - 0.4 - subH / 2 };
  }
  const titleEl = ctx.element('title', titleAt);
  titleEl.add(title.group);
  const subEl = ctx.element('subtitle', subAt);
  subEl.add(subLine ? subLine.group : subPara!.mesh);
  const bar = top ? null : style.accentPlane(0.7, 0.05);
  if (bar) {
    bar.mesh.geometry.translate(0.35, 0, 0);
    bar.mesh.position.set(-title.width / 2, title.height / 2 + 0.32, 0);
    titleEl.add(bar.mesh);
  }
  o.parent.add(titleEl, subEl);

  const shineColor = dark ? new THREE.Color(1, 1, 1) : style.accent.clone();
  return {
    title,
    update(t, start) {
      const tt = ctx.entranceTime('title', t);
      title.revealRise(tt, start, 0.05, 0.8, 0.25);
      const sw = seg(tt, start + 1.6, 1.2);
      title.shine(-6 + 12 * sw, sw > 0 && sw < 1 ? (dark ? 0.8 : 0.5) : 0, shineColor);
      if (bar) bar.mesh.scale.x = Math.max(0.001, easeInOutCubic(seg(tt, start - 0.2, 0.8)));
      const sk = easeOutCubic(seg(ctx.entranceTime('subtitle', t), start + 0.8, 1.0));
      if (subLine) subLine.setOpacity(sk);
      else subPara!.mat.opacity = sk;
    },
  };
}
