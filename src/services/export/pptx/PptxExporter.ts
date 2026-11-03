import type { Presentation, RichText } from '../../../core/model/types';
import { aspectInfo, deckAspect, framePixels } from '../../../core/layout/aspect';
import { resolveLook, slideTheme } from '../../../core/looks/catalog';
import { slideChrome, type SlideChrome } from '../../../core/footer';
import { styledSlide } from '../../../core/templates';
import { transitionForLevel } from '../../../core/motion';
import { MORPH_TRANSITION, morphNames } from '../../../core/morph';
import { resolveTransition, BLACK_TRANSITION } from '../../../core/transitions/catalog';
import { requireFont } from '../../../core/fonts/catalog';
import { resolveTextStyle } from '../../../core/objects/text';
import { loadImage } from '../../../engine/assets';
import { LookStyle } from '../../../engine/look';
import { renderStills } from '../stills';
import { zip, type ZipEntry } from '../zip';
import { MediaStore, Rels, slideContext, type ChartPart, type SlideContext } from './context';
import { canvasPng, objectsXml, pictureXml } from './objects';
import { applyMaster } from '../../../core/master/master';
import { geometry } from './geometry';
import { buildTargets, timingXml } from './timing';
import { chartRels } from './chart';
import { textBody, typeface } from './text';
import {
  appProps, contentTypes, coreProps, notesMasterRels, notesMasterXml, notesSlideRels, notesSlideXml, presProps,
  presentationXml, relsXml, rootRels, slideLayoutRels, slideLayoutXml, slideMasterRels, slideMasterXml, SP_TREE_HEAD,
  tableStyles, themeXml, viewProps,
} from './package';
import { NS, REL, XML_HEAD, esc, fontSize, pptxPage, solidFill, xfrm } from './xml';

/**
 * 导出 PowerPoint（.pptx）。两种方式：
 * - editable（缺省）：每一页的画面（智能页面、背景、光效）是这一页的背景图，自由元素（文字、形状、线条、图片、
 *   表格、图表、智能图示）转成 PowerPoint 自己的对象，页码页脚用 PowerPoint 的页码，演讲备注进备注栏。
 *   在 PowerPoint、WPS、Keynote 里可以继续改字、改数据。
 * - image：每一页整张是图片（和放映画面完全一样），加上备注。适合只拿去放映、不再修改的场合。
 *
 * 入场动画、镜头运动不导出（PowerPoint 做不出同样的效果）；转场换成 PowerPoint 的淡入淡出，
 * 平滑转场换成 PowerPoint 的"平滑"（配上对的元素起同样的 !! 名字，PowerPoint 按名字认同一个元素）。
 * 自由元素的点击动画写成 PowerPoint 的动画（见 timing.ts），放映时照样一下一下点出来。
 */
export type PptxMode = 'editable' | 'image';

export interface PptxOptions {
  mode: PptxMode;
  signal?: AbortSignal;
  onProgress?: (done: number, total: number) => void;
}

const APP = '发布会级演示编辑器';

export async function exportPptx(doc: Presentation, o: PptxOptions): Promise<Blob> {
  if (!doc.slides.length) throw new Error('演示里还没有页面');
  const editable = o.mode === 'editable';
  const total = doc.slides.length * 2;
  const ratio = deckAspect(doc);
  const page = pptxPage(ratio);
  const stills = await renderStills(doc, {
    ...framePixels(ratio), quality: 0.9, objects: !editable, chrome: !editable, signal: o.signal,
    onProgress: (d) => o.onProgress?.(d, total),
  });

  const morphs = morphNames(doc, (i) => effectiveTransition(doc, i).preset === MORPH_TRANSITION);
  const media = new MediaStore();
  const charts: ChartPart[] = [];
  const files: ZipEntry[] = [];
  const notes: number[] = [];

  for (const [i, raw] of doc.slides.entries()) {
    if (o.signal?.aborted) throw new DOMException('已取消', 'AbortError');
    const n = i + 1;
    const theme = slideTheme(doc.theme, raw);
    const rels = new Rels();
    rels.add(REL.slideLayout, '../slideLayouts/slideLayout1.xml');
    const ctx = slideContext({ look: resolveLook(theme), accent: doc.theme.accent, style: new LookStyle(theme), media, rels, charts, page });

    const bgId = rels.image(media.add(stills[i].jpeg, 'jpeg'));
    let shapes = '';
    let timing = '';
    if (editable) {
      const names = morphs.get(raw.id);
      // 母版元素（core/master）垫在每一页自己的元素下面，导出成每页上的普通形状
      const objects = (applyMaster(doc, raw).objects ?? []).map((obj) => (names?.has(obj.id) ? { ...obj, name: names.get(obj.id) } : obj));
      shapes = await objectsXml(objects, ctx);
      shapes += await chromeXml(slideChrome(doc, i), ctx);
      timing = timingXml(raw, buildTargets(raw, ctx.shapeIds), doc.theme.pace ?? 1, doc.theme.motion);
    }
    if (raw.notes?.trim()) {
      rels.add(REL.notesSlide, `../notesSlides/notesSlide${n}.xml`);
      files.push({ path: `ppt/notesSlides/notesSlide${n}.xml`, data: notesSlideXml(raw.notes) });
      files.push({ path: `ppt/notesSlides/_rels/notesSlide${n}.xml.rels`, data: notesSlideRels(n) });
      notes.push(n);
    }
    // 隐藏的页在 PowerPoint 里也是隐藏的（show="0"）
    const slideXml = `${XML_HEAD}<p:sld xmlns:a="${NS.a}" xmlns:r="${NS.r}" xmlns:p="${NS.p}"${raw.hidden ? ' show="0"' : ''}>`
      + `<p:cSld><p:bg><p:bgPr><a:blipFill dpi="0" rotWithShape="1"><a:blip r:embed="${bgId}"/><a:srcRect/><a:stretch><a:fillRect/></a:stretch></a:blipFill><a:effectLst/></p:bgPr></p:bg>`
      + `<p:spTree>${SP_TREE_HEAD}${shapes}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>`
      + `${transitionXml(doc, i)}${timing}</p:sld>`;
    files.push({ path: `ppt/slides/slide${n}.xml`, data: slideXml });
    files.push({ path: `ppt/slides/_rels/slide${n}.xml.rels`, data: relsXml(rels) });
    o.onProgress?.(doc.slides.length + n, total);
  }

  charts.forEach((c, k) => {
    files.push({ path: c.path, data: c.xml });
    files.push({ path: `ppt/charts/_rels/chart${k + 1}.xml.rels`, data: chartRels(k + 1) });
    files.push({ path: `ppt/embeddings/Microsoft_Excel_Worksheet${k + 1}.xlsx`, data: c.workbook });
  });

  const look = resolveLook(doc.theme);
  const style = new LookStyle(doc.theme);
  const themeColors = {
    dark: style.color('body'), light: look.background.top, accent: doc.theme.accent,
    headingFont: typeface(requireFont(look.fonts.heading)), bodyFont: typeface(requireFont(look.fonts.body)),
  };
  const slideRels = doc.slides.map((_, i) => ({ id: `rId${i + 3}`, type: REL.slide, target: `slides/slide${i + 1}.xml` }));
  const extra = doc.slides.length + 3;
  const presRels = [
    { id: 'rId1', type: REL.slideMaster, target: 'slideMasters/slideMaster1.xml' },
    { id: 'rId2', type: REL.notesMaster, target: 'notesMasters/notesMaster1.xml' },
    ...slideRels,
    { id: `rId${extra}`, type: REL.theme, target: 'theme/theme1.xml' },
    { id: `rId${extra + 1}`, type: REL.presProps, target: 'presProps.xml' },
    { id: `rId${extra + 2}`, type: REL.viewProps, target: 'viewProps.xml' },
    { id: `rId${extra + 3}`, type: REL.tableStyles, target: 'tableStyles.xml' },
  ];

  const entries: ZipEntry[] = [
    { path: '[Content_Types].xml', data: contentTypes({ slides: doc.slides.length, notes, charts: charts.length, media: media.files.map((f) => f.path) }) },
    { path: '_rels/.rels', data: rootRels() },
    { path: 'docProps/core.xml', data: coreProps(doc.title, APP) },
    { path: 'docProps/app.xml', data: appProps(doc.slides.length, APP, aspectInfo(doc.aspect).label) },
    { path: 'ppt/presentation.xml', data: presentationXml(slideRels.map((r) => r.id), page) },
    { path: 'ppt/_rels/presentation.xml.rels', data: relsXml(presRels) },
    { path: 'ppt/presProps.xml', data: presProps() },
    { path: 'ppt/viewProps.xml', data: viewProps() },
    { path: 'ppt/tableStyles.xml', data: tableStyles() },
    { path: 'ppt/theme/theme1.xml', data: themeXml(themeColors) },
    { path: 'ppt/theme/theme2.xml', data: themeXml({ ...themeColors, dark: '#000000', light: '#ffffff' }, '备注主题') },
    { path: 'ppt/slideMasters/slideMaster1.xml', data: slideMasterXml(look.background.top) },
    { path: 'ppt/slideMasters/_rels/slideMaster1.xml.rels', data: slideMasterRels() },
    { path: 'ppt/slideLayouts/slideLayout1.xml', data: slideLayoutXml() },
    { path: 'ppt/slideLayouts/_rels/slideLayout1.xml.rels', data: slideLayoutRels() },
    { path: 'ppt/notesMasters/notesMaster1.xml', data: notesMasterXml() },
    { path: 'ppt/notesMasters/_rels/notesMaster1.xml.rels', data: notesMasterRels() },
    ...files,
    ...media.files.map((f) => ({ path: f.path, data: f.data })),
  ];
  return new Blob([zip(entries)], { type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' });
}

// ---------- 转场 ----------

/** 第 index 页实际播放的转场（模板风格、动效强度都算上） */
function effectiveTransition(doc: Presentation, index: number) {
  return resolveTransition(transitionForLevel(styledSlide(doc, doc.slides[index]).transition, doc.theme.motion));
}

/**
 * 转场换成 PowerPoint 的淡入淡出（黑场 = 经过黑色），速度按时长。
 * 平滑转场写成 PowerPoint 2019 起的"平滑"（p159:morph），旧版 PowerPoint 和 WPS 不认识时退回淡入淡出。
 */
function transitionXml(doc: Presentation, index: number): string {
  if (index === 0) return '';
  const tr = effectiveTransition(doc, index);
  const spd = tr.duration < 0.5 ? 'fast' : tr.duration < 0.9 ? 'med' : 'slow';
  const fade = `<p:transition spd="${spd}">${tr.preset === BLACK_TRANSITION ? '<p:fade thruBlk="1"/>' : '<p:fade/>'}</p:transition>`;
  if (tr.preset !== MORPH_TRANSITION) return fade;
  return `<mc:AlternateContent xmlns:mc="${NS.mc}"><mc:Choice xmlns:p159="${NS.p159}" Requires="p159">`
    + `<p:transition spd="slow"><p159:morph option="byObject"/></p:transition></mc:Choice><mc:Fallback>${fade}</mc:Fallback></mc:AlternateContent>`;
}

// ---------- 页码、页脚、Logo ----------

/** 和 engine/chrome.ts 的尺寸一致：离画面边缘的距离、字高、Logo 的最大尺寸 */
const CHROME = { marginX: 0.36, marginY: 0.28, text: 0.15, logoH: 0.42, logoW: 1.8 };

/**
 * 页码用 PowerPoint 的页码字段（在 PowerPoint 里增删页面会自动重排），页脚文字是普通文字框，Logo 是图片。
 */
async function chromeXml(chrome: SlideChrome | undefined, ctx: SlideContext): Promise<string> {
  if (!chrome) return '';
  const out: string[] = [];
  const base = { ...resolveTextStyle({ size: CHROME.text, color: 'muted', font: 'body' }, 'box'), lineHeight: 1.3 };
  const h = CHROME.text * 1.3;
  // 贴着整个页面的四角（画面比例不是 16:9 时页面比设计区大）
  const { left, top } = ctx.page, right = -left, bottom = -top;
  const bottomY = bottom + CHROME.marginY + h / 2;
  const box = (x: number, w: number) => ({ x, y: bottomY, w, h });
  const sp = (name: string, b: { x: number; y: number; w: number; h: number }, body: string) =>
    `<p:sp><p:nvSpPr><p:cNvPr id="${ctx.nextId()}" name="${esc(name)}"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr>`
    + `<p:spPr>${xfrm(b, ctx.page)}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/></p:spPr>${body}</p:sp>`;

  if (chrome.text) {
    const w = (right - left) / 2;
    const rt: RichText = [{ runs: [{ text: chrome.text }] }];
    out.push(sp('页脚', box(left + CHROME.marginX + w / 2, w), textBody(rt, base, ctx, { anchor: 'ctr', noWrap: true })));
  }
  if (chrome.number) {
    const w = 2.4;
    const [, rest] = chrome.number.split(/(?=\s\/)/);
    const color = solidFill(ctx.resolve('muted'));
    const font = typeface(requireFont(ctx.look.fonts.body));
    const rPr = `<a:rPr lang="zh-CN" sz="${fontSize(CHROME.text)}" dirty="0">${color}<a:latin typeface="${esc(font)}"/><a:ea typeface="${esc(font)}"/></a:rPr>`;
    const num = chrome.number.split(' ')[0];
    const para = `<a:p><a:pPr algn="r"/><a:fld id="{B6F15528-21DE-4FAA-801E-634DDDAF4B2B}" type="slidenum">${rPr}<a:t>${esc(num)}</a:t></a:fld>`
      + `${rest ? `<a:r>${rPr}<a:t>${esc(rest)}</a:t></a:r>` : ''}</a:p>`;
    const body = `<p:txBody><a:bodyPr wrap="none" lIns="0" tIns="0" rIns="0" bIns="0" anchor="ctr"><a:noAutofit/></a:bodyPr><a:lstStyle/>${para}</p:txBody>`;
    out.push(sp('页码', box(right - CHROME.marginX - w / 2, w), body));
  }
  if (chrome.logo) {
    const img = await loadImage(chrome.logo);
    if (img?.naturalWidth && img.naturalHeight) {
      const ratio = img.naturalWidth / img.naturalHeight;
      const lh = Math.min(CHROME.logoH, CHROME.logoW / ratio), lw = lh * ratio;
      const atLeft = chrome.logoAt === 'top-left';
      const b = { x: atLeft ? left + CHROME.marginX + lw / 2 : right - CHROME.marginX - lw / 2, y: top - CHROME.marginY - lh / 2, w: lw, h: lh, rotation: 0 };
      // Logo 统一存成 PNG（保留透明）
      const c = document.createElement('canvas');
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      c.getContext('2d')!.drawImage(img, 0, 0);
      const rId = ctx.rels.image(ctx.media.add(await canvasPng(c), 'png', chrome.logo));
      out.push(pictureXml({ nv: `<p:cNvPr id="${ctx.nextId()}" name="Logo"/>`, rId, box: b, page: ctx.page, geometry: geometry('rect', lw, lh) }));
    }
  }
  return out.join('');
}
