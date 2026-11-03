import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import type { Build, Slide } from '../src/core/model/types';
import {
  AUTO_CLICK_GAP, AUTO_FIRST_CLICK, EMPHASIS_PRESETS, EXIT_PRESETS, LAYOUT_PLAYBACK, activeBuilds, autoBuildsEnd, autoClickTimes,
  buildTracks, clickCount, createBuild, listItemRefs, normalizeBuilds, scheduleBuilds, stepByStep, stepNumbers, trackStateAt, tracksFor,
} from '../src/core/builds';
import { createPresentation, createSlide } from '../src/core/model/factory';
import { normalizePresentation } from '../src/core/model/validate';
import { createShape } from '../src/core/objects';
import { objectRef } from '../src/core/objects/items';
import { EditorStore } from '../src/core/store/EditorStore';
import { addBuild, clearBuilds, moveBuild, removeBuild, setStepByStep, updateBuild } from '../src/core/commands';
import { PRESETS } from '../src/engine/motion/presets';
import { EMPHASIS } from '../src/engine/motion/emphasis';
import { applyBuildTrack } from '../src/engine/motion/builds';
import { ElementSlots, ENTRANCE_DONE } from '../src/engine/elements';
import { planManualTransition, planSlideFrame } from '../src/core/timeline';

const b = (ref: string, kind: Build['kind'], start: Build['start'], extra: Partial<Build> = {}): Build =>
  ({ id: `${ref}-${kind}-${start}-${Math.random()}`, ref, kind, preset: kind === 'enter' ? 'fade' : kind === 'exit' ? 'fade' : 'pulse', start, ...extra });

function bulletsSlide(n = 3): Slide {
  return createSlide('bullets', { title: '三个要点', items: Array.from({ length: n }, (_, i) => ({ head: `第 ${i + 1} 条`, desc: '' })) });
}

describe('点击动画：目录', () => {
  it('消失只用整体动作的入场预设，强调预设都有实现', () => {
    for (const p of EXIT_PRESETS) {
      expect(PRESETS[p.id], p.id).toBeDefined();
      expect(PRESETS[p.id].perUnit).toBeFalsy();
    }
    expect(Object.keys(EMPHASIS).sort()).toEqual(EMPHASIS_PRESETS.map((p) => p.id).sort());
  });

  it('不保持的强调播完回到原样', () => {
    const ease = (k: number) => k;
    for (const p of EMPHASIS_PRESETS) {
      const s = EMPHASIS[p.id](1, ease);
      if (p.holds) continue;
      expect(s.opacity ?? 1, p.id).toBeCloseTo(1);
      expect(s.scale ?? 1, p.id).toBeCloseTo(1);
      expect(s.x ?? 0, p.id).toBeCloseTo(0);
      expect(Math.abs(s.rz ?? 0) % (Math.PI * 2), p.id).toBeCloseTo(0);
    }
  });
});

describe('点击动画：排程', () => {
  it('单击时开始新的一步，同时和之后跟着上一项', () => {
    const builds = [
      b('a', 'enter', 'with'), // 第 0 步：翻页时自动播
      b('b', 'enter', 'click'),
      b('c', 'enter', 'with', { delay: 0.2 }),
      b('d', 'emphasis', 'after'),
      b('e', 'exit', 'click'),
    ];
    expect(clickCount(builds)).toBe(2);
    expect(stepNumbers(builds)).toEqual([0, 1, 1, 1, 2]);
    const s = scheduleBuilds(builds, [5]);
    expect(s.map((x) => x.step)).toEqual([0, 1, 1, 1, 2]);
    expect(s[0].begin).toBe(0);
    expect(s[1].begin).toBe(5);
    expect(s[2].begin).toBeCloseTo(5.2);
    // 强调接在"上一项"（c）播完之后：c 从 5.2 开始，出现默认 0.7 秒
    expect(s[3].begin).toBeCloseTo(5.9);
    // 第二次还没点
    expect(s[4].begin).toBe(Infinity);
  });

  it('自动点击：一步播完隔一会儿点下一步，第一次不早于页面入场', () => {
    const builds = [b('a', 'enter', 'click', { duration: 1 }), b('b', 'enter', 'click', { duration: 1 })];
    const clicks = autoClickTimes(builds, 100);
    expect(clicks[0]).toBe(AUTO_FIRST_CLICK);
    expect(clicks[1]).toBeCloseTo(AUTO_FIRST_CLICK + 1 + AUTO_CLICK_GAP);
  });

  it('自动点击放不下时按比例提前，保证在定格前播完', () => {
    const builds = Array.from({ length: 8 }, (_, i) => b(`x${i}`, 'enter', 'click', { duration: 1 }));
    const hold = 6;
    expect(autoBuildsEnd(builds, hold)).toBeLessThanOrEqual(hold + 1e-9);
    const clicks = autoClickTimes(builds, hold);
    for (let i = 1; i < clicks.length; i++) expect(clicks[i]).toBeGreaterThanOrEqual(clicks[i - 1]);
  });

  it('第一项是出现的东西开头不显示；先强调后出现的照样按出现算', () => {
    const tracks = buildTracks(scheduleBuilds([b('a', 'emphasis', 'click'), b('a', 'enter', 'click'), b('c', 'exit', 'click')], []));
    expect(tracks.get('a')!.hiddenAtStart).toBe(true);
    expect(tracks.get('c')!.hiddenAtStart).toBe(false);
  });

  it('某一时刻的状态：还没点时不显示，出现、强调、消失依次接上', () => {
    const builds = [b('a', 'enter', 'click', { duration: 1 }), b('a', 'emphasis', 'click', { preset: 'grow', duration: 1 }), b('a', 'exit', 'click', { duration: 1 })];
    const at = (clicks: number[], t: number) => trackStateAt(buildTracks(scheduleBuilds(builds, clicks)).get('a')!, t);
    expect(at([], 3).visibility).toMatchObject({ progress: 0, event: { kind: 'enter' } });
    expect(at([1], 1.5).visibility!.progress).toBeCloseTo(0.5);
    // 放大播完保持
    const grown = at([1, 3], 10);
    expect(grown.emphasis).toHaveLength(1);
    expect(grown.emphasis[0].progress).toBe(1);
    expect(at([1, 3, 5], 10).visibility).toMatchObject({ progress: 1, event: { kind: 'exit' } });
  });

  it('脉冲这类不保持的强调，播完就不再起作用', () => {
    const tracks = buildTracks(scheduleBuilds([b('a', 'emphasis', 'click', { duration: 1 })], [0]));
    expect(trackStateAt(tracks.get('a')!, 0.5).emphasis).toHaveLength(1);
    expect(trackStateAt(tracks.get('a')!, 2).emphasis).toHaveLength(0);
  });

  it('只排这一页还存在的东西；编辑画面（layout）不排', () => {
    const slide = { ...bulletsSlide(2), builds: [b('card1', 'enter', 'click'), b('card5', 'enter', 'click')] };
    expect(activeBuilds(slide).map((x) => x.ref)).toEqual(['card1']);
    expect(tracksFor(slide, LAYOUT_PLAYBACK, 5, 1).size).toBe(0);
    expect([...tracksFor(slide, { mode: 'clicks', clicks: [] }, 5, 1).keys()]).toEqual(['card1']);
  });

  it('放映的点击时刻按整体节奏换算成动画时间', () => {
    const slide = { ...bulletsSlide(1), builds: [b('card1', 'enter', 'click')] };
    const track = tracksFor(slide, { mode: 'clicks', clicks: [2] }, 5, 1.5).get('card1')!;
    expect(track.events[0].begin).toBeCloseTo(3);
  });
});

describe('点击动画：编辑', () => {
  it('逐条点出：每条一次点击，可以把上一条变暗', () => {
    const slide = bulletsSlide(3);
    const refs = listItemRefs(slide);
    expect(refs).toEqual(['card1', 'card2', 'card3']);
    const builds = stepByStep([b('title', 'emphasis', 'click'), b('card2', 'exit', 'click')], refs, { dimPrevious: true });
    expect(builds.map((x) => `${x.ref}:${x.kind}:${x.start}`)).toEqual([
      'title:emphasis:click',
      'card1:enter:click',
      'card2:enter:click', 'card1:emphasis:with',
      'card3:enter:click', 'card2:emphasis:with',
    ]);
    expect(builds.filter((x) => x.kind === 'emphasis' && x.ref !== 'title').every((x) => x.preset === 'dim')).toBe(true);
  });

  it('命令：添加、修改（换种类时换预设）、调整顺序、删除、清空，都能撤销', () => {
    const slide = bulletsSlide(2);
    const store = new EditorStore(createPresentation({ slides: [slide] }));
    const first = createBuild('title', 'enter');
    store.dispatch(addBuild(slide.id, first));
    store.dispatch(addBuild(slide.id, createBuild('card1', 'enter', 'after')));
    const s = () => store.getState().doc.slides[0];
    expect(s().builds).toHaveLength(2);
    store.dispatch(updateBuild(slide.id, first.id, { kind: 'emphasis' }));
    expect(s().builds![0]).toMatchObject({ kind: 'emphasis', preset: 'pulse' });
    store.dispatch(updateBuild(slide.id, first.id, { duration: 99 }));
    expect(s().builds![0].duration).toBe(5);
    store.dispatch(updateBuild(slide.id, first.id, { duration: undefined }));
    expect(s().builds![0].duration).toBeUndefined();
    store.dispatch(moveBuild(slide.id, 0, 1));
    expect(s().builds!.map((x) => x.ref)).toEqual(['card1', 'title']);
    store.dispatch(removeBuild(slide.id, first.id));
    expect(s().builds!.map((x) => x.ref)).toEqual(['card1']);
    store.dispatch(setStepByStep(slide.id, ['card1', 'card2']));
    expect(s().builds!.map((x) => x.ref)).toEqual(['card1', 'card2']);
    store.dispatch(clearBuilds(slide.id));
    expect(s().builds).toBeUndefined();
    store.undo();
    expect(s().builds).toHaveLength(2);
  });
});

describe('点击动画：文件校验', () => {
  it('去掉坏的项和指向不存在的东西的项，范围夹紧', () => {
    const shape = createShape('rect');
    const refs = new Set(['title', objectRef(shape.id)]);
    const out = normalizeBuilds([
      { id: 'x', ref: 'title', kind: 'enter', preset: 'rise', start: 'click', duration: 99, delay: -1 },
      { id: 'x', ref: objectRef(shape.id), kind: 'exit', preset: 'zoom-in', start: 'after' },
      { id: 'y', ref: 'ghost', kind: 'enter', preset: 'fade', start: 'click' },
      { id: 'z', ref: 'title', kind: 'exit', preset: 'typewriter', start: 'click' }, // 逐字的不能用来消失
      { id: 'w', ref: 'title', kind: 'wobble', preset: 'fade', start: 'click' },
      { id: 'v', ref: 'title', kind: 'enter', preset: 'fade', start: 'later' },
    ], refs)!;
    expect(out).toHaveLength(2);
    expect(out[0]).toEqual({ id: 'x', ref: 'title', kind: 'enter', preset: 'rise', start: 'click', duration: 5 });
    expect(out[1].id).not.toBe('x');
    expect(normalizeBuilds([], refs)).toBeUndefined();
  });

  it('打开文件时只留这一页的元素和自由元素', () => {
    const shape = createShape('rect');
    const slide = { ...bulletsSlide(2), objects: [shape], builds: [b('card4', 'enter', 'click'), b(objectRef(shape.id), 'enter', 'click'), b('obj:nope', 'enter', 'click')] };
    const doc = normalizePresentation(createPresentation({ slides: [slide] }));
    // card4 是列表最多条数以内的元素，加回第 4 条时还能用，所以保留
    expect(doc.slides[0].builds!.map((x) => x.ref)).toEqual(['card4', objectRef(shape.id)]);
  });
});

describe('点击动画：画面计划和引擎', () => {
  it('预览和导出缺省自动点击，转场时两页各用各的', () => {
    const doc = createPresentation({ slides: [bulletsSlide(1), bulletsSlide(1)] });
    expect(planSlideFrame(doc, 0, 1).main.builds).toEqual({ mode: 'auto' });
    expect(planSlideFrame(doc, 0, 1, LAYOUT_PLAYBACK).main.builds).toEqual({ mode: 'layout' });
    const plan = planManualTransition(doc.slides[0], 3, doc.slides[1], 0.1, undefined, { from: { mode: 'clicks', clicks: [1] }, to: { mode: 'clicks', clicks: [] } })!;
    expect(plan.from!.builds).toEqual({ mode: 'clicks', clicks: [1] });
    expect(plan.main.builds).toEqual({ mode: 'clicks', clicks: [] });
  });

  it('要等点击才出现的元素：自带入场跳到结束，点击前不画，播完回到原样', () => {
    const slots = new ElementSlots([{ key: 'title', label: '标题', enterAt: 0 }]);
    const g = slots.create('title');
    g.add(new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ transparent: true })));
    const tracks = buildTracks(scheduleBuilds([b('title', 'enter', 'click', { preset: 'rise', duration: 1 })], [2]));
    slots.setTracks(tracks);
    expect(slots.entranceTime('title', 0.3)).toBe(ENTRANCE_DONE);
    let undo = slots.applyMotions(1);
    expect(g.visible).toBe(false);
    undo();
    expect(g.visible).toBe(true);
    undo = slots.applyMotions(2.5);
    expect(g.position.y).toBeLessThan(0);
    undo();
    expect(g.position.y).toBe(0);
    undo = slots.applyMotions(10);
    expect(g.position.y).toBeCloseTo(0);
    undo();
    slots.setTracks(new Map());
    expect(slots.entranceTime('title', 0.3)).toBe(0.3);
  });

  it('消失倒着播入场，播完不画；强调叠加并能还原', () => {
    const g = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ transparent: true });
    g.add(new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat));
    const tracks = buildTracks(scheduleBuilds([
      b('a', 'emphasis', 'click', { preset: 'dim', duration: 1, easing: 'smooth' }),
      b('a', 'exit', 'click', { preset: 'fade', duration: 1, easing: 'smooth' }),
    ], [0, 5]));
    const track = tracks.get('a')!;
    let undo = applyBuildTrack(g, track, 2);
    expect(mat.opacity).toBeCloseTo(0.3);
    undo();
    expect(mat.opacity).toBe(1);
    undo = applyBuildTrack(g, track, 5.5);
    expect(mat.opacity).toBeGreaterThan(0);
    expect(mat.opacity).toBeLessThan(0.3);
    undo();
    undo = applyBuildTrack(g, track, 7);
    expect(g.visible).toBe(false);
    undo();
    expect(g.visible).toBe(true);
    expect(mat.opacity).toBe(1);
  });
});
