import * as THREE from 'three';
import type { EffectRenderer } from '../../engine/types';
import { seg, lerp, easeOutCubic, easeInOutCubic, disposeTree, SAFE, settleCamera } from '../../engine/kit';

/**
 * 金句：一句话逐字浮现。版式：
 * - center 居中：主题色引号在上，金句居中，出处在下
 * - left 靠左大引号：一个超大的淡色引号压在左上角，金句贴左，出处前一道短线
 * - portrait 配人像：左边是人像照片，右边是金句和出处
 */
export const render: EffectRenderer = {
  type: 'quote',
  create(ctx, props) {
    const root = new THREE.Group();
    const { style, variant } = ctx;
    const portrait = variant === 'portrait';
    const center = variant === 'center';

    const bg = style.backdrop(77, 0.4);
    root.add(bg.object);
    const glow = style.glow(ctx.accent, 8);
    glow.mesh.position.set(center ? 0 : -2.5, 0.4, -2);
    glow.mesh.scale.set(1.4, 0.7, 1);
    root.add(glow.mesh);

    // ---- 人像 ----
    const photoW = 3.5, photoH = 4.6;
    const photoX = SAFE.left + photoW / 2;
    const photo = portrait ? style.imagePanel(ctx.images.photo, photoW, photoH, { radius: 0.18, hint: '上传人像' }) : null;
    if (photo) {
      const el = ctx.element('photo', { x: photoX, y: -0.05 });
      el.add(photo.mesh);
      root.add(el);
    }

    // ---- 金句 ----
    // 靠左大引号：引号挂在左边距里，金句整体往右让出一栏
    const colX = portrait ? photoX + photoW / 2 + 0.75 : center ? 0 : SAFE.left + 1.65;
    const colW = portrait ? SAFE.right - colX : center ? 9.4 : SAFE.right - colX - 0.3;
    const align = center ? 'center' as const : 'left' as const;
    const size = portrait ? 0.56 : center ? 0.66 : 0.7;
    const quote = style.headingBlock(String(props.quote), size, colW, { maxLines: portrait ? 4 : 3, align });

    // 引号：居中、配人像版式是金句上方的主题色引号；靠左版式是挂在左边距里的大引号
    const hanging = variant === 'left';
    const markSize = center ? 1.5 : portrait ? 1.3 : 2.7;
    const mark = style.textBlock('“', markSize, 3, { display: true, weight: 800, maxLines: 1, align: 'left', color: style.textColor('accent') });
    const markAlpha = hanging ? 0.9 : 1;

    // ---- 出处：作者 · 身份 ----
    const author = style.textBlock(String(props.author), 0.3, colW, { weight: 700, maxLines: 1, align, role: 'ink' });
    const role = String(props.role ?? '').trim();
    const roleText = role ? style.textBlock(role, 0.22, colW, { role: 'muted', maxLines: 1, align, spacing: 0.08 }) : null;
    // 没有出处时（纯金句）不画短线，也不给出处留位置
    const hasAuthor = String(props.author ?? '').trim() !== '' || !!role;
    const dash = center || !hasAuthor ? null : style.accentPlane(0.55, 0.04);

    // 竖直方向：引号（不挂在边距里时）+ 金句 + 出处整体居中
    const gap = 0.55;
    const authorH = hasAuthor ? author.height + (roleText ? 0.12 + roleText.height : 0) : 0;
    const markH = hanging ? 0 : markSize * 0.55;
    const stack = markH + quote.height + (hasAuthor ? gap + authorH : 0);
    const top = stack / 2 + 0.05;
    const quoteY = top - markH - quote.height / 2;
    const quoteX = center ? 0 : colX + quote.width / 2;
    const quoteEl = ctx.element('quote', { x: quoteX, y: quoteY });
    quoteEl.add(quote.group);
    root.add(quoteEl);
    // 引号挂在金句元素里，跟着金句一起被拖动
    // 引号字形在字框里偏上，字框中心要比想要的位置低一些
    // 中文字体的引号画在全角字框的右半边，挂在左边时按字框右边缘对齐
    const markX = center ? -mark.width / 2 : hanging ? -quote.width / 2 - 0.3 - mark.width : -quote.width / 2 - markSize * 0.06;
    const markY = hanging ? quote.height / 2 - markSize * 0.25 : quote.height / 2 + markSize * 0.12;
    mark.group.position.set(markX + mark.width / 2, markY, -0.05);
    quoteEl.add(mark.group);

    const authorTop = quoteY - quote.height / 2 - gap;
    const indent = dash ? 0.8 : 0;
    const authorX = center ? 0 : colX + indent;
    const authorEl = ctx.element('author', { x: authorX, y: authorTop - authorH / 2 });
    author.group.position.set(center ? 0 : author.width / 2, authorH / 2 - author.height / 2, 0);
    authorEl.add(author.group);
    if (roleText) {
      roleText.group.position.set(center ? 0 : roleText.width / 2, -authorH / 2 + roleText.height / 2, 0);
      authorEl.add(roleText.group);
    }
    if (dash) {
      dash.mesh.geometry.translate(0.275, 0, 0);
      dash.mesh.position.set(-indent, authorH / 2 - author.height / 2, 0);
      authorEl.add(dash.mesh);
    }
    root.add(authorEl);

    const from: [number, number, number] = portrait ? [1.4, 0, 11] : center ? [0, -0.3, 11.4] : [-1.2, 0.4, 11.2];
    const quoteLen = Array.from(String(props.quote)).length;
    const stagger = Math.max(0.025, Math.min(0.07, 2.2 / Math.max(1, quoteLen)));

    return {
      root,
      update(t) {
        settleCamera(ctx.camera, t, from, 5);
        bg.update(t, 0.4 * easeOutCubic(seg(t, 0, 1.2)));
        glow.mat.opacity = 0.15 * easeInOutCubic(seg(t, 0.3, 2.2)) + 0.02 * Math.sin(t * 1.1);

        if (photo) {
          const tp = ctx.entranceTime('photo', t);
          const k = easeOutCubic(seg(tp, 0.2, 1.4));
          photo.mat.opacity = k;
          photo.mesh.position.x = lerp(-0.6, 0, k);
          photo.mesh.scale.setScalar(lerp(1.04, 1, easeOutCubic(seg(tp, 0.2, 5))));
        }

        const tq = ctx.entranceTime('quote', t);
        const mk = easeOutCubic(seg(tq, 0.3, 1));
        mark.setOpacity(mk * markAlpha);
        mark.group.position.y = markY + (1 - mk) * 0.3;
        quote.revealRise(tq, 0.5, stagger, 0.9, 0.2);

        const ta = ctx.entranceTime('author', t);
        const ak = easeOutCubic(seg(ta, 2.2, 1));
        author.setOpacity(ak);
        roleText?.setOpacity(easeOutCubic(seg(ta, 2.5, 1)));
        if (dash) dash.mesh.scale.x = Math.max(0.001, easeInOutCubic(seg(ta, 2.0, 0.8)));
        author.group.position.y = authorH / 2 - author.height / 2 - (1 - ak) * 0.12;
      },
      dispose: () => disposeTree(root),
    };
  },
};
