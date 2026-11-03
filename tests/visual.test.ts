import { describe, expect, it } from 'vitest';
import type { ImageObject, ModelObject, ShapeObject, TextObject, VideoObject } from '../src/core/model/types';
import { createPresentation, createSlide } from '../src/core/model/factory';
import {
  IMAGE_FILTER_PRESETS, TEXT_EFFECT_PRESETS, applyFormat, applyImageFilter, copyFormat, createImage, createModel, createShape, createText,
  createVideo, filterPixel, formatMediaTime, gradientLine, matchFilterPreset, matchTextEffectPreset, modelPoseAt, normalizeImageFilter,
  normalizeObject, normalizeTextEffect, scaleObject, textEffectBleed, videoRange, videoStateAt,
} from '../src/core/objects';
import { EMPHASIS_PRESETS, PLAY_PRESET, createBuild, playBuildsOf, presetsForItem } from '../src/core/builds';
import { assetRefs } from '../src/core/io/projectFile';
import { resolveLook } from '../src/core/looks/catalog';
import { resolveTextStyle } from '../src/core/objects/text';
import { richFromPlain } from '../src/core/richtext';
import { paragraphs } from '../src/services/export/pptx/text';
import { mediaLocal } from '../src/engine/objects/ObjectLayer';
import type { BuildTrack } from '../src/core/builds/schedule';

/** v1.16：发布会质感——文字特效、形状效果、图片调色、视频和 3D 模型元素 */

const close = (a: number, b: number) => expect(Math.abs(a - b)).toBeLessThan(1e-6);

describe('文字特效', () => {
  it('规范化：种类不认识、缺颜色的丢掉；数值夹进范围、角度规范到 0～359', () => {
    expect(normalizeTextEffect({ kind: 'sparkle' })).toBeUndefined();
    expect(normalizeTextEffect({ kind: 'gradient', from: 'accent' })).toBeUndefined();
    expect(normalizeTextEffect({ kind: 'gradient', from: '#FF0000', to: 'heading', angle: -90 })).toEqual({ kind: 'gradient', from: '#ff0000', to: 'heading', angle: 270 });
    expect(normalizeTextEffect({ kind: 'glow', color: 'accent', size: 9 })).toEqual({ kind: 'glow', color: 'accent', size: 1 });
    expect(normalizeTextEffect({ kind: 'metal', tone: 'platinum' })).toEqual({ kind: 'metal', tone: 'silver' });
    expect(normalizeTextEffect({ kind: 'outline', width: 0 })).toEqual({ kind: 'outline', width: 0.01 });
  });

  it('画廊里的预设都是合法的，选中后能认出是哪一个；文本框保存再打开特效还在', () => {
    for (const p of TEXT_EFFECT_PRESETS) {
      expect(normalizeTextEffect(p.effect)).toEqual(p.effect);
      expect(matchTextEffectPreset(p.effect)?.id).toBe(p.id);
    }
    const t = { ...createText('title'), effect: TEXT_EFFECT_PRESETS[3].effect } as TextObject;
    expect((normalizeObject(JSON.parse(JSON.stringify(t))) as TextObject).effect).toEqual(t.effect);
  });

  it('渐变线：任何角度都铺满框（两个对角落在 0 和 1 上）', () => {
    expect(gradientLine(0, 100, 50)).toEqual({ x0: 0, y0: 25, x1: 100, y1: 25 });
    const v = gradientLine(90, 100, 50);
    close(v.x0, 50); close(v.y0, 0); close(v.y1, 50);
    // 45°：左上角投影到渐变线上是 0，右下角是 1
    const d = gradientLine(45, 100, 50);
    const t = (x: number, y: number) => ((x - d.x0) * (d.x1 - d.x0) + (y - d.y0) * (d.y1 - d.y0)) / ((d.x1 - d.x0) ** 2 + (d.y1 - d.y0) ** 2);
    close(t(0, 0), 0);
    close(t(100, 50), 1);
  });

  it('特效探出字框的余量：发光、立体字按方向，没有特效为 0', () => {
    expect(textEffectBleed(undefined)).toEqual({ x: 0, y: 0 });
    expect(textEffectBleed({ kind: 'glow', color: 'accent', size: 0.5 })).toEqual({ x: 0.6, y: 0.6 });
    const b = textEffectBleed({ kind: 'extrude', depth: 0.2, angle: 90 });
    close(b.x, 0.02);
    close(b.y, 0.22);
  });

  it('导出 PowerPoint：渐变字是渐变填充，发光字有 glow，镂空字只有轮廓线', () => {
    const look = resolveLook({});
    const base = resolveTextStyle({ size: 0.6 }, 'box');
    const ctx = { look, resolve: (c: string) => (c.startsWith('#') ? c : '#3366ff') };
    const rt = richFromPlain('发布会');
    const grad = paragraphs(rt, base, { ...ctx, effect: { kind: 'gradient', from: '#ff0000', to: '#0000ff', angle: 90 } });
    expect(grad).toContain('<a:gradFill');
    expect(grad).toContain('<a:lin ang="5400000"');
    expect(paragraphs(rt, base, { ...ctx, effect: { kind: 'glow', color: 'accent', size: 0.4 } })).toContain('<a:glow rad=');
    const outline = paragraphs(rt, base, { ...ctx, effect: { kind: 'outline', width: 0.05 } });
    expect(outline).toMatch(/<a:ln w="\d+"><a:solidFill>.*<\/a:ln><a:noFill\/>/);
  });
});

describe('形状效果', () => {
  it('渐变、玻璃、发光边、内阴影存进文件；不填充时渐变没有意义，丢掉', () => {
    const s = { ...createShape('round-rect'), fill: '#112233', gradient: { to: '#ffffff', angle: 400 }, glass: 2, glow: { color: 'accent', size: 0.3, strength: 0.5 }, innerShadow: { color: '#000000', opacity: 0.4, blur: 0.1 } };
    const n = normalizeObject(s) as ShapeObject;
    expect(n.gradient).toEqual({ to: '#ffffff', angle: 40 });
    expect(n.glass).toBe(1);
    expect(n.glow).toEqual({ color: 'accent', size: 0.3, strength: 0.5 });
    expect(n.innerShadow).toEqual({ color: '#000000', opacity: 0.4, blur: 0.1 });
    expect((normalizeObject({ ...s, fill: 'none' }) as ShapeObject).gradient).toBeUndefined();
    expect((normalizeObject({ ...s, glass: 0, glow: { color: 'accent', strength: 0 } }) as ShapeObject).glass).toBeUndefined();
  });

  it('等比缩放时发光范围、内阴影深度跟着缩放', () => {
    const s = normalizeObject({ ...createShape('rect'), glow: { color: 'accent', size: 0.2, strength: 1 }, innerShadow: { color: '#000000', opacity: 0.5, blur: 0.1 } }) as ShapeObject;
    const big = scaleObject(s, 2, [0, 0]) as ShapeObject;
    expect(big.glow!.size).toBe(0.4);
    expect(big.innerShadow!.blur).toBe(0.2);
  });

  it('格式刷带上特效：形状到形状刷效果，文本框到文本框刷文字特效', () => {
    const from = normalizeObject({ ...createShape('rect'), glass: 0.5, glow: { color: 'accent', size: 0.2, strength: 1 } }) as ShapeObject;
    const to = applyFormat(createShape('ellipse'), copyFormat(from)) as ShapeObject;
    expect(to.glass).toBe(0.5);
    expect(to.glow).toEqual(from.glow);
    const t1 = { ...createText('title'), effect: { kind: 'metal', tone: 'gold' } } as TextObject;
    expect((applyFormat(createText('body'), copyFormat(t1)) as TextObject).effect).toEqual({ kind: 'metal', tone: 'gold' });
    // 源元素没有特效：刷过去清掉对方的特效
    expect((applyFormat(t1, copyFormat(createText('body'))) as TextObject).effect).toBeUndefined();
  });
});

describe('图片调色', () => {
  it('规范化：0 不存，全是 0 就没有调色；预设都能认出来', () => {
    expect(normalizeImageFilter({ brightness: 0, contrast: 0 })).toBeUndefined();
    expect(normalizeImageFilter({ saturation: -3, fade: -1, warmth: 0.333 })).toEqual({ saturation: -1, warmth: 0.33 });
    for (const p of IMAGE_FILTER_PRESETS) expect(matchFilterPreset(p.filter)?.id).toBe(p.id);
    expect(matchFilterPreset(undefined)?.id).toBe('none');
  });

  it('黑白去掉颜色、暖调偏黄、褪色把黑色抬成灰；透明的像素不动', () => {
    const [r, g, b] = filterPixel(1, 0, 0, { saturation: -1 });
    close(r, g); close(g, b);
    const warm = filterPixel(0.5, 0.5, 0.5, { warmth: 1 });
    expect(warm[0]).toBeGreaterThan(warm[2]);
    expect(filterPixel(0, 0, 0, { fade: 1 })[0]).toBeGreaterThan(0.1);
    const px = new Uint8ClampedArray([200, 50, 50, 255, 200, 50, 50, 0]);
    applyImageFilter(px, { saturation: -1 });
    expect(px[0]).toBe(px[1]);
    expect([...px.slice(4)]).toEqual([200, 50, 50, 0]);
  });

  it('柔化边缘不超过短边的一半，缩放时跟着变；格式刷带上调色', () => {
    const img = { ...createImage('data:image/png;base64,AAAA', 400, 200), feather: 99, filter: { contrast: 0.2 } } as ImageObject;
    const n = normalizeObject(img) as ImageObject;
    expect(n.feather).toBe(Math.min(2, n.h / 2));
    expect((scaleObject({ ...n, feather: 0.1 }, 3, [0, 0]) as ImageObject).feather).toBeCloseTo(0.3);
    const other = applyFormat(createImage('data:image/png;base64,BBBB', 100, 100), copyFormat(n)) as ImageObject;
    expect(other.filter).toEqual({ contrast: 0.2 });
  });
});

describe('视频元素', () => {
  const video = (o: Partial<VideoObject> = {}) => ({ ...createVideo('asset:abcd1234', 12, 1920, 1080), ...o });

  it('规范化：文件必须在素材库里、要有时长；裁剪范围夹在视频里且至少留 0.5 秒', () => {
    expect(normalizeObject({ ...video(), src: 'data:video/mp4;base64,AAAA' })).toBeUndefined();
    expect(normalizeObject({ ...video(), length: 0 })).toBeUndefined();
    const n = normalizeObject(video({ trimStart: 11.9, trimEnd: 3 })) as VideoObject;
    expect(n.trimStart).toBe(11.5);
    expect(n.trimEnd).toBeUndefined();
    expect(videoRange(n)).toEqual({ start: 11.5, end: 12, span: 0.5 });
    expect(normalizeObject(video({ trimStart: 0, trimEnd: 12 }))).not.toHaveProperty('trimStart');
  });

  it('某一刻该在第几秒：没开始停在起点，循环绕回，不循环播完停在最后', () => {
    const o = video({ trimStart: 2, trimEnd: 6 });
    expect(videoStateAt(o, null)).toEqual({ time: 2, playing: false });
    expect(videoStateAt(o, -1)).toEqual({ time: 2, playing: false });
    expect(videoStateAt(o, 1.5)).toEqual({ time: 3.5, playing: true });
    expect(videoStateAt(o, 9)).toEqual({ time: 6, playing: false });
    expect(videoStateAt({ ...o, loop: true }, 9)).toEqual({ time: 3, playing: true });
    expect(formatMediaTime(75.25)).toBe('1:15.3');
  });

  it('什么时候开始播：缺省跟着出现；点击出现的按那一项；有"播放视频"按它（还没点到就不播）', () => {
    const clock = { real: 3, pace: 1 };
    expect(mediaLocal(undefined, undefined, clock)).toBeCloseTo(2.7);
    expect(mediaLocal(undefined, 1, clock)).toBe(2);
    const ev = (kind: 'enter' | 'emphasis', preset: string, begin: number) =>
      ({ build: createBuild('obj:v', kind, 'click', preset), kind, preset, easing: 'smooth', step: 1, begin, duration: 0.5 });
    const enter: BuildTrack = { hiddenAtStart: true, events: [ev('enter', 'fade', 2)] };
    expect(mediaLocal(enter, undefined, clock)).toBe(1);
    const play: BuildTrack = { hiddenAtStart: false, events: [ev('emphasis', PLAY_PRESET, Infinity)] };
    expect(mediaLocal(play, undefined, clock)).toBeNull();
    // 整体节奏 2 倍：动画时间 4 秒的点击 = 真实的第 2 秒
    expect(mediaLocal({ ...play, events: [ev('emphasis', PLAY_PRESET, 4)] }, undefined, { real: 3, pace: 2 })).toBe(1);
  });

  it('"播放视频"只给视频用；文件引用会打包进工程文件', () => {
    expect(EMPHASIS_PRESETS.some((p) => p.id === PLAY_PRESET)).toBe(true);
    expect(presetsForItem('emphasis', false).some((p) => p.id === PLAY_PRESET)).toBe(false);
    expect(presetsForItem('emphasis', true).some((p) => p.id === PLAY_PRESET)).toBe(true);
    const v = video();
    const b = createBuild(`obj:${v.id}`, 'emphasis', 'click', PLAY_PRESET);
    expect(playBuildsOf([b, createBuild(`obj:${v.id}`, 'emphasis')], `obj:${v.id}`)).toEqual([b]);
    const slide = { ...createSlide('title', {}), objects: [v, { ...createModel('asset:model001'), id: 'm' }] };
    expect(assetRefs(createPresentation({ slides: [slide] })).sort()).toEqual(['abcd1234', 'model001']);
  });
});

describe('3D 模型元素', () => {
  it('规范化：示意产品（空 src）或素材库里的 .glb；俯仰、自转夹进范围', () => {
    expect(normalizeObject({ ...createModel(), src: 'https://x/a.glb' })).toBeUndefined();
    const n = normalizeObject({ ...createModel('asset:model001'), pitch: 200, spin: -500, ground: false }) as ModelObject;
    expect(n.pitch).toBe(60);
    expect(n.spin).toBe(-90);
    expect(n.ground).toBe(false);
    expect(normalizeObject({ ...createModel(), spin: 0 })).not.toHaveProperty('spin');
  });

  it('转角是时间的纯函数：缺省 3/4 侧面，自转按秒累加', () => {
    expect(modelPoseAt({}, 5)).toEqual({ yaw: -30, pitch: 10 });
    expect(modelPoseAt({ yaw: 0, spin: 20 }, 2.5)).toEqual({ yaw: 50, pitch: 10 });
  });
});
