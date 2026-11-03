import { describe, expect, it } from 'vitest';
import type { LineObject, Presentation, ShapeObject, SlideObject } from '../src/core/model/types';
import { createPresentation, createSlide } from '../src/core/model/factory';
import { normalizePresentation } from '../src/core/model/validate';
import { findSlide } from '../src/core/model/queries';
import { applyBrand, normalizeBrand } from '../src/core/brand';
import {
  MASTER_OBJECT_PREFIX, MASTER_SLIDE_ID, applyMaster, hasMaster, isMasterObjectId, masterSlide, pagesUsingMaster,
} from '../src/core/master';
import {
  applyBrandKit, importBrandAndMaster, insertObjects, moveObjectsToMaster, setBrand, setMaster, setSlideBackground, setSlidesMasterHidden,
  updateObject,
} from '../src/core/commands';
import { createShape, createVideo } from '../src/core/objects';
import { styledSlide, deckFromUserTemplate, templateOfDeck, normalizeTemplateName } from '../src/core/templates';
import { planSlideFrame } from '../src/core/timeline';
import { assetRefs } from '../src/core/io/projectFile';
import { MORPH_TRANSITION } from '../src/core/morph';
import { importPptx } from '../src/services/import/pptx/PptxImporter';
import { importPptxMaster } from '../src/services/import/pptx/master';
import { EMU, PNG_1PX, buildPptx, shape } from './fixtures/pptxBuilder';

/** v1.17：品牌套件、母版、我的模板、导入 PowerPoint 母版 */

const deck = (n = 2): Presentation => createPresentation({ title: '路演', slides: Array.from({ length: n }, () => createSlide('blank')) });
const rect = (fill = '#e63c28', o: Partial<ShapeObject> = {}): ShapeObject => ({ ...createShape('rect'), fill, ...o });
const withMasterObjects = (doc: Presentation, objects: SlideObject[]) => setMaster({ objects }).run(doc);

describe('品牌套件', () => {
  it('规范化：颜色小写、去重、最多 8 个；不认识的字体去掉；没有颜色就不要', () => {
    const colors = ['#E63C28', '#e63c28', '#222B45', 'red', ...Array.from({ length: 9 }, (_, i) => `#0000${String(i).padStart(2, '0')}`)];
    const b = normalizeBrand({ name: '  星火   科技 ', colors, font: 'no-such-font', logo: 'javascript:alert(1)' })!;
    expect(b.colors[0]).toBe('#e63c28');
    expect(b.colors).toHaveLength(8);
    expect(new Set(b.colors).size).toBe(8);
    expect(b.name).toBe('星火 科技');
    expect(b.font).toBeUndefined();
    expect(b.logo).toBeUndefined();
    expect(normalizeBrand({ colors: ['nope'] })).toBeUndefined();
  });

  it('应用：主色 → 主题色、字体 → 标题字体、Logo → 页脚；可以只应用一部分，什么都没变返回原文档', () => {
    const doc = deck();
    const brand = { name: '星火', colors: ['#e63c28', '#222b45'], font: 'noto-serif', logo: 'data:image/png;base64,AAAA' };
    const next = applyBrand(doc, brand);
    expect(next.theme.accent).toBe('#e63c28');
    expect(next.theme.font).toBe('noto-serif');
    expect(next.footer?.logo).toBe(brand.logo);
    expect(next.brand).toEqual(brand);
    expect(applyBrand(next, brand)).toBe(next);
    const colorsOnly = applyBrand(doc, brand, { font: false, logo: false });
    expect(colorsOnly.theme.font).toBeUndefined();
    expect(colorsOnly.footer).toBeUndefined();
    // 只记下品牌：主题色不变
    const kept = setBrand(brand).run(doc);
    expect(kept.brand?.name).toBe('星火');
    expect(kept.theme.accent).toBe(doc.theme.accent);
    expect(applyBrandKit(brand).run(doc).theme.accent).toBe('#e63c28');
  });

  it('品牌存进文件，Logo 是素材库文件时打包进工程文件', () => {
    const doc = { ...deck(), brand: { colors: ['#112233'], logo: 'asset:logo1' } };
    const back = normalizePresentation(JSON.parse(JSON.stringify(doc)));
    expect(back.brand).toEqual({ colors: ['#112233'], logo: 'asset:logo1' });
    expect(assetRefs(back)).toContain('logo1');
  });
});

describe('母版', () => {
  it('母版是一张虚拟页面：findSlide 找得到、同一个母版总是同一个对象；没有母版时是空白页', () => {
    const doc = withMasterObjects(deck(), [rect()]);
    const m = findSlide(doc, MASTER_SLIDE_ID)!;
    expect(m.id).toBe(MASTER_SLIDE_ID);
    expect(m.objects).toHaveLength(1);
    expect(masterSlide(doc)).toBe(m);
    expect(masterSlide(deck()).objects).toBeUndefined();
    expect(hasMaster(doc)).toBe(true);
    expect(hasMaster(deck())).toBe(false);
  });

  it('改页面的命令对母版同样有效：插入、修改、背景都写回母版，页面不受影响', () => {
    const doc = deck();
    const shape = rect();
    const a = insertObjects(MASTER_SLIDE_ID, [shape]).run(doc);
    expect(a.master?.objects?.map((o) => o.id)).toEqual([shape.id]);
    expect(a.slides).toBe(doc.slides);
    const b = updateObject(MASTER_SLIDE_ID, shape.id, { x: 2 }).run(a);
    expect(b.master?.objects?.[0].x).toBe(2);
    const c = setSlideBackground([MASTER_SLIDE_ID], { kind: 'color', color: '#ffffff' }).run(b);
    expect(c.master?.background).toEqual({ kind: 'color', color: '#ffffff' });
    // 母版上什么都不剩时整个去掉
    expect(setMaster(undefined).run(c).master).toBeUndefined();
  });

  it('画出来的页面：母版元素垫在最下面，id 加前缀、锁定、没有入场动画，连接线跟着改；页面没背景时用母版背景', () => {
    const a = rect('#111111', { id: 'a', motion: { preset: 'fade' } } as Partial<ShapeObject>);
    const b = rect('#222222', { id: 'b', x: 3 });
    const line: LineObject = { id: 'l', kind: 'line', x: 1, y: 0, w: 2, stroke: { color: '#000000', width: 0.02 }, from: { id: 'a', side: 'e' }, to: { id: 'b', side: 'w' } };
    let doc = setMaster({ objects: [a, b, line], background: { kind: 'color', color: '#000000' } }).run(deck());
    const own = rect('#ffffff', { id: 'own' });
    doc = insertObjects(doc.slides[0].id, [own]).run(doc);
    const shown = applyMaster(doc, doc.slides[0]);
    expect(shown.objects!.map((o) => o.id)).toEqual(['master:a', 'master:b', 'master:l', 'own']);
    expect(shown.objects!.slice(0, 3).every((o) => o.locked && !o.motion && isMasterObjectId(o.id))).toBe(true);
    const placedLine = shown.objects![2] as LineObject;
    expect(placedLine.from?.id).toBe(`${MASTER_OBJECT_PREFIX}a`);
    expect(placedLine.to?.id).toBe(`${MASTER_OBJECT_PREFIX}b`);
    expect(shown.background).toEqual({ kind: 'color', color: '#000000' });
    // 页面自己的背景优先；styledSlide（渲染、放映、导出都用它）带着母版
    const own2 = setSlideBackground([doc.slides[0].id], { kind: 'color', color: '#ff0000' }).run(doc);
    expect(applyMaster(own2, own2.slides[0]).background).toEqual({ kind: 'color', color: '#ff0000' });
    expect(styledSlide(doc, doc.slides[0]).objects).toHaveLength(4);
    // 母版本身不再叠一层母版
    expect(applyMaster(doc, masterSlide(doc))).toBe(masterSlide(doc));
  });

  it('某一页不用母版：只这一页没有母版元素和母版背景', () => {
    let doc = withMasterObjects(deck(3), [rect()]);
    doc = setSlidesMasterHidden([doc.slides[0].id], true).run(doc);
    expect(doc.slides[0].hideMaster).toBe(true);
    expect(applyMaster(doc, doc.slides[0]).objects).toBeUndefined();
    expect(applyMaster(doc, doc.slides[1]).objects).toHaveLength(1);
    expect(pagesUsingMaster(doc)).toBe(2);
    const back = normalizePresentation(JSON.parse(JSON.stringify(doc)));
    expect(back.slides[0].hideMaster).toBe(true);
    expect(setSlidesMasterHidden([doc.slides[0].id], false).run(doc).slides[0].hideMaster).toBeUndefined();
  });

  it('平滑切换：相邻两页的母版元素配成一对，看起来纹丝不动', () => {
    let doc = withMasterObjects(deck(2), [rect('#123456', { id: 'logo' })]);
    doc = { ...doc, slides: [doc.slides[0], { ...doc.slides[1], transition: { preset: MORPH_TRANSITION } }] };
    const plan = planSlideFrame(doc, 1, 0.1);
    expect(plan.transition?.pairs).toContainEqual({ from: 'master:logo', to: 'master:logo' });
  });

  it('放到母版：元素从页面拿走、去掉动画，id 撞了换新的；接在留下的元素上的线头断开', () => {
    const keep = rect('#000000', { id: 'keep' });
    const logo = rect('#ff0000', { id: 'logo', motion: { preset: 'fade' } } as Partial<ShapeObject>);
    const line: LineObject = { id: 'l', kind: 'line', x: 0, y: 0, w: 2, stroke: { color: '#000000', width: 0.02 }, from: { id: 'keep', side: 'e' } };
    let doc = withMasterObjects(deck(), [rect('#00ff00', { id: 'logo' })]);
    doc = insertObjects(doc.slides[0].id, [keep, logo, line]).run(doc);
    const next = moveObjectsToMaster(doc.slides[0].id, ['logo', 'l']).run(doc);
    expect(next.slides[0].objects?.map((o) => o.id)).toEqual(['keep']);
    const master = next.master!.objects!;
    expect(master).toHaveLength(3);
    expect(master[1].id).not.toBe('logo');
    expect(master[1].motion).toBeUndefined();
    expect((master[2] as LineObject).from).toBeUndefined();
    // 没选中页面上的元素：不变
    expect(moveObjectsToMaster(doc.slides[0].id, ['nope']).run(doc)).toBe(doc);
  });

  it('文件：母版元素规范化（去掉动画、丢掉坏数据），视频文件打包进工程文件；旧文件没有母版照常打开', () => {
    const video = createVideo('asset:clip1', 10, 16, 9);
    const doc = { ...deck(), master: { objects: [{ ...rect(), motion: { preset: 'fade' } }, { kind: 'bogus' }, video] } } as unknown as Presentation;
    const back = normalizePresentation(JSON.parse(JSON.stringify(doc)));
    expect(back.master?.objects).toHaveLength(2);
    expect(back.master?.objects?.[0].motion).toBeUndefined();
    expect(assetRefs(back)).toContain('clip1');
    expect(normalizePresentation(JSON.parse(JSON.stringify(deck()))).master).toBeUndefined();
  });
});

describe('我的模板', () => {
  it('存为模板缺省不带备注；用模板新建换上新 id，分节跟着换，品牌和母版都在', () => {
    let doc = withMasterObjects(deck(3), [rect()]);
    doc = applyBrand(doc, { colors: ['#e63c28'] });
    doc = {
      ...doc,
      slides: doc.slides.map((s, i) => (i === 0 ? { ...s, notes: '开场白' } : s)),
      sections: [{ id: 's1', name: '开场', start: doc.slides[0].id }, { id: 's2', name: '产品', start: doc.slides[2].id }],
    };
    const tpl = templateOfDeck(doc);
    expect(tpl.slides[0].notes).toBeUndefined();
    expect(templateOfDeck(doc, { keepNotes: true }).slides[0].notes).toBe('开场白');
    const fresh = deckFromUserTemplate(tpl, '新路演');
    expect(fresh.id).not.toBe(doc.id);
    expect(fresh.title).toBe('新路演');
    expect(fresh.slides.map((s) => s.id).some((id) => doc.slides.some((s) => s.id === id))).toBe(false);
    expect(fresh.sections?.map((x) => x.start)).toEqual([fresh.slides[0].id, fresh.slides[2].id]);
    expect(fresh.master?.objects).toHaveLength(1);
    expect(fresh.brand?.colors).toEqual(['#e63c28']);
    expect(normalizeTemplateName('   ')).toBe('我的模板');
    expect(normalizeTemplateName('a'.repeat(80))).toHaveLength(40);
  });
});

describe('导入 PowerPoint 的母版和品牌', () => {
  const logo = `<p:pic><p:nvPicPr><p:cNvPr id="20" name="Logo"/><p:cNvPicPr/><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="rIdImg"/><a:stretch><a:fillRect/></a:stretch></p:blipFill>
<p:spPr><a:xfrm><a:off x="${10 * EMU}" y="${EMU / 4}"/><a:ext cx="${EMU}" cy="${EMU / 2}"/></a:xfrm><a:prstGeom prst="rect"/></p:spPr></p:pic>`;
  const bar = shape({ prst: 'rect', x: 0, y: 0, cx: 12192000, cy: EMU / 8, fill: '<a:solidFill><a:srgbClr val="E63C28"/></a:solidFill>' });

  it('只导入母版：装饰 → 母版，主题配色 → 品牌色，最小的图片当 Logo，PowerPoint 缺省的白底标出来', async () => {
    const bytes = buildPptx([{ shapes: '' }], { masterShapes: bar + logo, masterImage: PNG_1PX });
    const r = await importPptxMaster(bytes, '星火科技模板.pptx');
    expect(r.master?.objects?.map((o) => o.kind)).toEqual(['shape', 'image']);
    expect(r.objects).toBe(2);
    expect(r.brand?.name).toBe('星火科技模板');
    expect(r.brand?.colors.slice(0, 2)).toEqual(['#4472c4', '#ed7d31']);
    expect(r.brand?.logo).toMatch(/^data:image\/png/);
    expect(r.background).toMatchObject({ tone: 'light', plain: true });
  });

  it('整份导入：第一页的母版装饰进母版（不再复制到每一页），主题成为品牌', async () => {
    const res = await importPptx(buildPptx([{ shapes: '' }, { shapes: '' }], { masterShapes: bar }), '路演.pptx');
    expect(res.doc.master?.objects).toHaveLength(1);
    expect(res.doc.slides.every((s) => !s.objects?.length)).toBe(true);
    expect(res.doc.brand?.colors[0]).toBe('#4472c4');
  });

  it('应用：品牌和母版一步完成；母版里有 Logo 时不再放到页脚；背景深浅和风格不同时换风格', () => {
    const doc = deck();
    const brand = { colors: ['#e63c28'], logo: 'data:image/png;base64,AAAA' };
    const withBoth = importBrandAndMaster(brand, { objects: [rect()] }, 'light').run(doc);
    expect(withBoth.theme.accent).toBe('#e63c28');
    expect(withBoth.footer?.logo).toBeUndefined();
    expect(withBoth.master?.objects).toHaveLength(1);
    expect(withBoth.theme.look).toBe('studio');
    // 已经是深色风格、背景也是深色：风格不换
    expect(importBrandAndMaster(undefined, undefined, 'dark').run(doc)).toBe(doc);
    // 只有品牌：Logo 放到页脚
    expect(importBrandAndMaster(brand, undefined).run(doc).footer?.logo).toBe(brand.logo);
  });
});
