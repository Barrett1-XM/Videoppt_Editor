import { describe, expect, it } from 'vitest';
import { lerpBox, matchObjects, morphEntry, morphNames } from '../src/core/morph';
import { createPresentation, createSlide } from '../src/core/model/factory';
import { createImage, createShape, createText } from '../src/core/objects';
import { duplicateSlide } from '../src/core/commands';
import { EditorStore } from '../src/core/store/EditorStore';
import { styledSlide } from '../src/core/templates';
import { planManualTransition, planSlideFrame } from '../src/core/timeline';
import { transitionForLevel } from '../src/core/motion';
import type { Slide, SlideObject } from '../src/core/model/types';

const at = <T extends SlideObject>(o: T, x: number, y: number, patch: Partial<T> = {}): T => ({ ...o, x, y, ...patch });

describe('平滑切换：认同一个元素', () => {
  it('名字相同 > id 相同 > 同种元素内容相同；每个元素只配一次，种类不同不配', () => {
    const title = createText('title', '发布会');
    const logo = createShape('rect');
    const named = { ...createText('body', '甲'), name: '卖点' };
    const from = [title, logo, named, createText('body', '只在上一页')];
    const to = [
      at(title, 3, 1),
      { ...createText('body', '乙'), name: '卖点' },
      { ...createText('title', '发布会'), id: 'other' },
      at({ ...createImage('data:image/png;base64,AAAA', 1, 1), id: logo.id }, 0, 0),
    ];
    const pairs = matchObjects(from, to);
    expect(pairs).toContainEqual({ from: named.id, to: to[1].id });
    expect(pairs).toContainEqual({ from: title.id, to: title.id });
    // 内容相同的第二个标题：上一页的标题已经配过对了
    expect(pairs.some((p) => p.to === 'other')).toBe(false);
    // id 相同但种类变了（形状 → 图片）不配
    expect(pairs.some((p) => p.from === logo.id)).toBe(false);
    expect(pairs).toHaveLength(2);
  });

  it('按内容配对：id 不同但文字一样的文本框；太短的文字不算；隐藏的元素不参与', () => {
    const a = createText('body', '续航 48 小时');
    const b = { ...createText('body', '续航 48 小时'), id: 'b' };
    expect(matchObjects([a], [b])).toEqual([{ from: a.id, to: 'b' }]);
    expect(matchObjects([createText('body', '一')], [{ ...createText('body', '一'), id: 'c' }])).toEqual([]);
    expect(matchObjects([{ ...a, hidden: true }], [a])).toEqual([]);
  });

  it('插值：角度走最短的方向', () => {
    const a = { x: 0, y: 0, w: 2, h: 1, rotation: 350 };
    const b = { x: 4, y: 2, w: 4, h: 3, rotation: 10 };
    expect(lerpBox(a, b, 0.5)).toEqual({ x: 2, y: 1, w: 3, h: 2, rotation: 360 });
    expect(lerpBox(a, b, 1).rotation).toBe(370);
    expect(lerpBox({ ...a, rotation: 0 }, { ...b, rotation: 90 }, 0.5).rotation).toBe(45);
  });
});

describe('平滑切换：进入的页面', () => {
  const base = createSlide('blank');
  const title = { ...createText('title', '发布会'), motion: { preset: 'rise' } } as SlideObject;
  const fresh = { ...createText('body', '新出现的'), motion: { preset: 'fade' } } as SlideObject;
  const prev: Slide = { ...base, objects: [title] };
  const cur: Slide = { ...createSlide('blank'), transition: { preset: 'morph' }, objects: [at(title, 2, 1), fresh] };

  it('配上对的元素不播入场动画，新元素照常；镜头没设置时固定', () => {
    const out = morphEntry(prev, cur);
    expect(out.objects![0].motion).toBeUndefined();
    expect(out.objects![1].motion).toEqual({ preset: 'fade' });
    expect(out.camera).toEqual({ preset: 'static' });
    expect(morphEntry(prev, { ...cur, camera: { preset: 'push-in' } }).camera).toEqual({ preset: 'push-in' });
  });

  it('styledSlide 自动处理用平滑进入的页面；画面计划带上配对', () => {
    const doc = createPresentation({ title: 't', slides: [prev, cur] });
    expect(styledSlide(doc, cur).objects![0].motion).toBeUndefined();
    expect(styledSlide(doc, prev)).toBe(prev);
    const plan = planSlideFrame(doc, 1, 0.3);
    expect(plan.transition?.preset).toBe('morph');
    expect(plan.transition?.pairs).toEqual([{ from: title.id, to: title.id }]);
    const manual = planManualTransition(prev, 5, cur, 0.2, { preset: 'morph' });
    expect(manual?.transition?.pairs).toHaveLength(1);
    expect(planManualTransition(prev, 5, cur, 0.2, { preset: 'crossfade' })?.transition?.pairs).toBeUndefined();
  });

  it('复制页面做平滑切换：副本保留元素 id、用平滑进入', () => {
    const store = new EditorStore(createPresentation({ title: 't', slides: [prev] }));
    store.dispatch(duplicateSlide(prev.id, { morph: true }));
    const [a, b] = store.getState().doc.slides;
    expect(b.transition).toEqual({ preset: 'morph' });
    expect(b.objects![0].id).toBe(a.objects![0].id);
    expect(store.getState().selectedId).toBe(b.id);
  });

  it('动效强度：克制时一镜到底换成叠化、平滑保留；静态时都换成叠化', () => {
    expect(transitionForLevel({ preset: 'pan' }, 'subtle')?.preset).toBe('crossfade');
    expect(transitionForLevel({ preset: 'morph' }, 'subtle')?.preset).toBe('morph');
    expect(transitionForLevel({ preset: 'morph' }, 'static')?.preset).toBe('crossfade');
  });
});

describe('平滑切换：导出 PowerPoint 的名字', () => {
  it('沿着平滑衔接的页面把同一个元素连成一串，起同样的 !! 名字；不是平滑进入的页面不起名', () => {
    const t = createText('title', '发布会');
    const s1 = { ...createSlide('blank'), objects: [t] };
    const s2 = { ...createSlide('blank'), transition: { preset: 'morph' }, objects: [at(t, 1, 0)] };
    const s3 = { ...createSlide('blank'), transition: { preset: 'morph' }, objects: [at(t, 2, 0)] };
    const s4 = { ...createSlide('blank'), objects: [at(t, 3, 0)] };
    const doc = createPresentation({ title: 't', slides: [s1, s2, s3, s4] });
    const names = morphNames(doc, (i) => doc.slides[i].transition?.preset === 'morph');
    const n1 = names.get(s1.id)!.get(t.id);
    expect(n1).toMatch(/^!!/);
    expect(names.get(s2.id)!.get(t.id)).toBe(n1);
    expect(names.get(s3.id)!.get(t.id)).toBe(n1);
    expect(names.get(s4.id)).toBeUndefined();
  });
});
