import { describe, expect, it } from 'vitest';
import { TemplateCatalog, TEMPLATE_CATEGORIES, applyTemplate, presentationFromTemplate, styledSlide } from '../src/core/templates';
import { EffectCatalog } from '../src/core/effects/catalog';
import { normalizePresentation } from '../src/core/model/validate';
import { normalizeCamera } from '../src/core/camera';
import { normalizeTransition } from '../src/core/transitions';
import { normalizeMotions } from '../src/core/motion';
import { normalizeMusic } from '../src/core/music/catalog';
import { allElementKeys, isListField } from '../src/core/effects/types';
import { switchTemplate, setSlideCamera, setMusic } from '../src/core/commands';
import { EditorStore } from '../src/core/store/EditorStore';
import { samplePresentation } from '../src/core/io/samples';
import { seriesOf, ringShares } from '../src/effects/chart/series';
import { createSlide } from '../src/core/model/factory';
import { LOOKS, findLook } from '../src/core/looks';

describe('内置模板', () => {
  const all = TemplateCatalog.list();

  it('45 套模板：发布会 9 套，路演、汇报各 8 套，活动、品牌、分享各 6 套，答辩 2 套，id 不重复', () => {
    expect(all).toHaveLength(45);
    const expected: Record<string, number> = { launch: 9, pitch: 8, review: 8, event: 6, brand: 6, course: 6, defense: 2 };
    for (const c of TEMPLATE_CATEGORIES) expect(all.filter((t) => t.category === c.id), c.id).toHaveLength(expected[c.id]);
    expect(new Set(all.map((t) => t.id)).size).toBe(all.length);
  });

  it('模板的版式、本页风格、列表条数都合法，并且同一套模板里用到了多种版式', () => {
    for (const t of all) {
      for (const s of t.slides) {
        const meta = EffectCatalog.require(s.effect);
        if (s.variant) expect(meta.variants.map((v) => v.id), `${t.id}/${s.effect}`).toContain(s.variant);
        if (s.look) expect(findLook(s.look), `${t.id}/${s.effect}`).toBeDefined();
        for (const f of meta.fields.filter(isListField)) {
          const items = s.props?.[f.key];
          if (items === undefined) continue;
          expect(Array.isArray(items), `${t.id}/${s.effect}.${f.key}`).toBe(true);
          const list = items as Record<string, unknown>[];
          expect(list.length, `${t.id}/${s.effect}.${f.key}`).toBeGreaterThanOrEqual(f.min);
          expect(list.length, `${t.id}/${s.effect}.${f.key}`).toBeLessThanOrEqual(f.max);
          for (const it of list) for (const k of Object.keys(it)) expect(f.fields.map((x) => x.key), `${t.id}/${s.effect}.${f.key}.${k}`).toContain(k);
        }
      }
      // 不是每页都用默认版式，模板之间才拉得开差距
      expect(t.slides.some((s) => s.variant), t.id).toBe(true);
    }
  });

  it('同一个场景里每套模板的画面风格都不一样，所有风格都有模板在用', () => {
    for (const c of TEMPLATE_CATEGORIES) {
      const looks = all.filter((t) => t.category === c.id).map((t) => t.theme.look);
      expect(new Set(looks).size, c.id).toBe(looks.length);
    }
    for (const t of all) expect(findLook(t.theme.look), t.id).toBeDefined();
    for (const l of LOOKS) expect(all.some((t) => t.theme.look === l.id), l.id).toBe(true);
  });

  it('模板数据全部合法：效果存在、字段存在，风格经过规范化后不变', () => {
    for (const t of all) {
      if (t.music) expect(normalizeMusic(t.music), t.id).toEqual(t.music);
      for (const s of t.slides) {
        const meta = EffectCatalog.require(s.effect);
        for (const k of Object.keys(s.props ?? {})) expect(meta.defaults, `${t.id}/${s.effect}.${k}`).toHaveProperty(k);
      }
      for (const [effect, style] of Object.entries(t.styles)) {
        const meta = EffectCatalog.require(effect);
        if (style.camera) expect(normalizeCamera(style.camera), `${t.id}/${effect}`).toEqual(style.camera);
        if (style.transition) expect(normalizeTransition(style.transition), `${t.id}/${effect}`).toEqual(style.transition);
        if (style.motions) expect(Object.keys(normalizeMotions(style.motions, allElementKeys(meta)) ?? {})).toEqual(Object.keys(style.motions));
      }
    }
  });

  it('用模板新建的演示能通过校验，并且记住模板、主题和音乐', () => {
    for (const t of all) {
      const doc = presentationFromTemplate(t);
      const checked = normalizePresentation(structuredClone(doc));
      expect(checked.templateId).toBe(t.id);
      expect(checked.slides).toHaveLength(t.slides.length);
      expect(checked.theme).toEqual(t.theme);
      expect(checked.music).toEqual(t.music);
      expect(checked.footer).toEqual(t.footer);
    }
  });

  it('模板页面带的自由元素、备注原样进入新演示：元素经过规范化后不变，id 每次新建都不同', () => {
    for (const t of all) {
      const a = presentationFromTemplate(t), b = presentationFromTemplate(t);
      const checked = normalizePresentation(structuredClone(a));
      t.slides.forEach((s, i) => {
        const where = `${t.id}#${i + 1}`;
        expect(checked.slides[i].notes, where).toBe(s.notes);
        const objects = checked.slides[i].objects ?? [];
        expect(objects.length, where).toBe(s.objects?.length ?? 0);
        objects.forEach((o, k) => {
          const { id: _id, ...rest } = o;
          const { id: _src, ...want } = s.objects![k];
          expect(rest, `${where}/${o.kind}`).toEqual(want);
          expect(o.id).not.toBe(b.slides[i].objects![k].id);
        });
      });
    }
  });

  it('答辩模板：每页都有讲稿备注，页码常驻，动效克制；空白页都有标题，内容不超出画面', () => {
    for (const t of all.filter((x) => x.category === 'defense')) {
      expect(t.footer?.number, t.id).toBe(true);
      expect(['static', 'subtle'], t.id).toContain(t.theme.motion);
      for (const [i, s] of t.slides.entries()) {
        expect(s.notes?.trim(), `${t.id}#${i + 1}`).toBeTruthy();
        if (s.effect !== 'blank') continue;
        expect(s.objects?.some((o) => o.id === 'heading'), `${t.id}#${i + 1}`).toBe(true);
        for (const o of s.objects!) {
          const h = 'h' in o && typeof o.h === 'number' ? o.h : 0;
          expect(Math.abs(o.x) + o.w / 2, `${t.id}#${i + 1}/${o.id}`).toBeLessThanOrEqual(5.6 - 0.3);
          expect(Math.abs(o.y) + h / 2, `${t.id}#${i + 1}/${o.id}`).toBeLessThanOrEqual(3.15 - 0.3);
        }
      }
    }
  });
});

describe('模板风格与页面设置', () => {
  it('页面自己的设置优先于模板默认', () => {
    const doc = presentationFromTemplate(TemplateCatalog.get('launch-flagship')!);
    const number = doc.slides.find((s) => s.effect === 'number')!;
    expect(styledSlide(doc, number).camera?.preset).toBe('dolly-zoom');
    const own = { ...number, camera: { preset: 'static' } };
    expect(styledSlide(doc, own).camera?.preset).toBe('static');
  });

  it('换模板：保留内容和自己改过的设置，换主题、节奏和配乐；自己上传的音乐不换', () => {
    const store = new EditorStore(presentationFromTemplate(TemplateCatalog.get('launch-flagship')!));
    const id = store.getState().doc.slides[1].id;
    store.dispatch(setSlideCamera(id, { preset: 'truck' }));
    store.dispatch(switchTemplate('launch-neon'));
    const doc = store.getState().doc;
    expect(doc.templateId).toBe('launch-neon');
    expect(doc.theme).toEqual(TemplateCatalog.get('launch-neon')!.theme);
    expect(doc.music).toEqual(TemplateCatalog.get('launch-neon')!.music);
    expect(doc.slides[1].camera).toEqual({ preset: 'truck' });
    expect(doc.slides[0].props.title).toBe('重新定义影像');
    // 未改过的页面跟着新模板走
    expect(styledSlide(doc, doc.slides[2]).camera?.preset).toBe('truck'); // ENERGETIC.imagetext

    store.dispatch(setMusic({ src: 'asset:mysong' }));
    store.dispatch(switchTemplate('launch-minimal'));
    expect(store.getState().doc.music).toEqual({ src: 'asset:mysong' });
    store.undo();
    expect(store.getState().doc.templateId).toBe('launch-neon');
  });

  it('没有模板的旧文档行为不变', () => {
    const doc = samplePresentation();
    expect(styledSlide(doc, doc.slides[0])).toBe(doc.slides[0]);
    expect(applyTemplate(doc, TemplateCatalog.get('pitch-clarity')!).slides).toBe(doc.slides);
  });

  it('换成带页脚的模板不会改演示自己的页码页脚（页脚文字是内容）', () => {
    const doc = presentationFromTemplate(TemplateCatalog.get('pitch-clarity')!);
    expect(applyTemplate(doc, TemplateCatalog.get('defense-venture')!).footer).toBeUndefined();
    const own = { ...doc, footer: { number: true as const } };
    expect(applyTemplate(own, TemplateCatalog.get('defense-thesis')!).footer).toEqual({ number: true });
  });
});

describe('图表数据', () => {
  it('列表数据转成数据点：非数字和负数按 0', () => {
    expect(seriesOf([{ label: '一月', value: 10 }, { label: '二月', value: 20.5 }, { label: '三月', value: 'abc' }, { label: '四月', value: -3 }])).toEqual([
      { label: '一月', value: 10 }, { label: '二月', value: 20.5 }, { label: '三月', value: 0 }, { label: '四月', value: 0 },
    ]);
    expect(seriesOf([])).toEqual([]);
  });
  it('环形图占比之和为 1，全为 0 时平分', () => {
    const r = ringShares([{ label: '', value: 1 }, { label: '', value: 3 }]);
    expect(r).toEqual([{ start: 0, share: 0.25 }, { start: 0.25, share: 0.75 }]);
    expect(ringShares([{ label: '', value: 0 }, { label: '', value: 0 }]).map((x) => x.share)).toEqual([0.5, 0.5]);
  });
  it('下拉字段的非法值会被修复成默认值', () => {
    const doc = samplePresentation();
    doc.slides.push({ ...createSlide('chart'), props: { chartType: 'pie3d' } });
    expect(normalizePresentation(doc).slides.at(-1)!.props.chartType).toBe('bar');
  });
});
