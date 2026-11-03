import type { AspectId, Presentation, Slide, SlideObject } from '../../../core/model/types';
import { createPresentation, createSlide, DEFAULT_ACCENT } from '../../../core/model/factory';
import { normalizePresentation } from '../../../core/model/validate';
import { aspectInfo, DEFAULT_ASPECT } from '../../../core/layout/aspect';
import { MAX_OBJECTS } from '../../../core/objects/normalize';
import { luminance } from './colors';
import { LOOK_FOR_TONE } from '../../../core/looks/catalog';
import { ImportReport, readMaster, type MasterScope, type SlideScope } from './context';
import { IDENTITY, PageMapper, nearestAspect } from './geometry';
import { PptxPackage } from './package';
import { readTree } from './shapes';
import { readBackground, readNotes, readTransition } from './slide';
import { brandFromMaster } from './brand';
import { unzip, ZipError } from './unzip';
import { path } from './xml';

/**
 * 导入 PowerPoint（.pptx）：每一页变成一个空白页面，上面是可以直接改的自由元素——文字、形状、线条、图片、
 * 表格、图表、智能图示；背景、转场、演讲备注、画面比例照搬。
 * 母版上的装饰（Logo、色条……）进我们的母版（v1.17 起，见 core/master），版式上的装饰锁定在各页底层；
 * 主题的配色和标题字体成为品牌套件。用了第二套母版的页面，那套母版的装饰也锁定在页面上。
 *
 * 只认 .pptx（Office 2007 起的格式）；老的 .ppt 是另一种二进制格式，请用户先另存为 .pptx。
 * 导入时没法完全还原的地方（自定义形状、合并单元格、EMF 图片……）记在报告里告诉用户。
 */

export class ImportError extends Error {}

export interface PptxImportOptions {
  /** 按这个画面比例放（加到现有演示里时用现有演示的比例）。缺省按幻灯片的页面大小选最接近的 */
  aspect?: AspectId;
  /** 图片字节 → data URL，可以在这里缩小图片（浏览器里用画布）。缺省原样转成 data URL */
  image?: (bytes: Uint8Array, mime: string) => Promise<string | undefined>;
  signal?: AbortSignal;
  onProgress?: (done: number, total: number) => void;
}

export interface ImportSummary {
  slides: number;
  objects: number;
  images: number;
  tables: number;
  charts: number;
  diagrams: number;
  notes: number;
  /** 没导入的东西和次数 */
  skipped: { reason: string; count: number }[];
  /** 近似处理的东西和次数 */
  approximated: { reason: string; count: number }[];
}

export interface PptxImport {
  doc: Presentation;
  summary: ImportSummary;
}

/** 浅色背景用"纯白棚拍"，深色背景用"黑白高定"（文字颜色都从 PowerPoint 照搬，风格只影响以后新加的东西） */
const LIGHT_LOOK = LOOK_FOR_TONE.light;
const DARK_LOOK = LOOK_FOR_TONE.dark;

/** 老的 .ppt（OLE 复合文档）的文件头 */
const OLE_MAGIC = [0xd0, 0xcf, 0x11, 0xe0];

export function toDataUrl(bytes: Uint8Array, mime: string): string {
  let bin = '';
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) bin += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  return `data:${mime};base64,${btoa(bin)}`;
}

export async function openPackage(bytes: Uint8Array): Promise<PptxPackage> {
  if (OLE_MAGIC.every((b, i) => bytes[i] === b)) throw new ImportError('这是老版本的 .ppt 文件。请先在 PowerPoint 或 WPS 里"另存为" .pptx 再导入。');
  let files: Map<string, Uint8Array>;
  try {
    files = await unzip(bytes);
  } catch (e) {
    if (e instanceof ZipError) throw new ImportError('文件打不开：它不是 PowerPoint 文件，或者已经损坏。');
    throw e;
  }
  const pkg = new PptxPackage(files);
  if (!pkg.has(pkg.presentationPath)) throw new ImportError('文件里没有演示文稿内容：它可能是 Word、Excel 文件，或者已经损坏。');
  return pkg;
}

export async function importPptx(bytes: Uint8Array, fileName: string, o: PptxImportOptions = {}): Promise<PptxImport> {
  const pkg = await openPackage(bytes);
  const { cx, cy } = pkg.slideSize();
  const aspect = o.aspect ?? nearestAspect(cx, cy);
  const page = new PageMapper(cx, cy, aspectInfo(aspect).ratio);
  const report = new ImportReport();
  const defaultTextStyle = path(pkg.xml(pkg.presentationPath), 'p:defaultTextStyle');
  const image = o.image ?? (async (b: Uint8Array, mime: string) => toDataUrl(b, mime));
  const masters = new Map<string, MasterScope>();
  const masterOf = (p: string) => {
    let m = masters.get(p);
    if (!m) masters.set(p, (m = readMaster(pkg, p)));
    return m;
  };

  const slidePaths = pkg.slidePaths();
  if (!slidePaths.length) throw new ImportError('这个演示文稿里没有幻灯片。');
  const slides: Slide[] = [];
  const tones: (string | undefined)[] = [];
  let accent: string | undefined;
  /** 第一页用的母版成为我们的母版，它的装饰只读一次 */
  let primary: { path: string; decor: SlideObject[] } | undefined;

  for (const [i, slidePath] of slidePaths.entries()) {
    if (o.signal?.aborted) throw new DOMException('已取消', 'AbortError');
    const sld = pkg.xml(slidePath);
    const layoutPath = pkg.relOfType(slidePath, 'slideLayout');
    const layout = layoutPath ? pkg.xml(layoutPath) : undefined;
    const masterPath = layoutPath ? pkg.relOfType(layoutPath, 'slideMaster') : undefined;
    const master = masterPath ? masterOf(masterPath) : masterOf('');
    accent ??= master.theme.accent;
    const scope: SlideScope = { pkg, page, report, master, defaultTextStyle, layoutPath, layout, part: slidePath, image };

    // 版式、母版上的装饰（Logo、色块、线条）：页面或版式写了 showMasterSp="0" 时不显示
    const objects: SlideObject[] = [];
    const showLayout = sld?.attrs.showMasterSp !== '0';
    const showMaster = showLayout && layout?.attrs.showMasterSp !== '0';
    const readMasterDecor = () => readTree(path(master.xml, 'p:cSld/p:spTree'), { ...scope, part: masterPath! }, IDENTITY, { decorOnly: true });
    if (masterPath && !primary) primary = { path: masterPath, decor: await readMasterDecor() };
    const onPrimary = !!masterPath && masterPath === primary?.path;
    const decor: SlideObject[] = [];
    if (showMaster && masterPath && !onPrimary) decor.push(...(await readMasterDecor()));
    if (showLayout && layoutPath) decor.push(...(await readTree(path(layout, 'p:cSld/p:spTree'), { ...scope, part: layoutPath }, IDENTITY, { decorOnly: true })));
    objects.push(...decor.map((d) => ({ ...d, locked: true as const })));
    objects.push(...(await readTree(path(sld, 'p:cSld/p:spTree'), scope, IDENTITY)));
    if (objects.length > MAX_OBJECTS) report.approximate(`元素超过 ${MAX_OBJECTS} 个的页面（多出的没有导入）`);

    const parts = [{ path: slidePath, xml: sld }, { path: layoutPath ?? '', xml: layout }, { path: master.path, xml: master.xml }];
    const bg = await readBackground(parts, scope);
    tones.push(bg.tone);

    const slide = createSlide('blank');
    slide.objects = objects.slice(0, MAX_OBJECTS);
    // 母版装饰在我们的母版上；这一页不显示母版装饰、或者用的是另一套母版时，关掉母版
    if (!(showMaster && onPrimary) && primary?.decor.length) slide.hideMaster = true;
    slide.background = bg.background;
    slide.transition = readTransition(sld);
    const notes = readNotes(scope, slidePath);
    if (notes) {
      slide.notes = notes;
      report.notes++;
    }
    slides.push(slide);
    report.slides++;
    report.objects += slide.objects.length;
    o.onProgress?.(i + 1, slidePaths.length);
  }

  // 整份的风格按第一页背景的深浅；和它深浅不同的页单独用另一种
  const lookOf = (tone: string | undefined) => (tone && luminance(tone) < 0.45 ? DARK_LOOK : LIGHT_LOOK);
  const deckLook = lookOf(tones[0]);
  slides.forEach((s, i) => {
    const look = lookOf(tones[i]);
    if (look !== deckLook) s.look = look;
  });

  const title = pkg.title() ?? (fileName.replace(/\.[^.]+$/, '').trim() || '导入的演示');
  const doc = createPresentation({
    title,
    theme: { accent: accent ?? DEFAULT_ACCENT, look: deckLook },
    slides,
    ...(aspect !== DEFAULT_ASPECT ? { aspect } : {}),
  });
  if (primary?.decor.length) doc.master = { objects: primary.decor };
  const brand = primary && brandFromMaster(masterOf(primary.path), title);
  if (brand) doc.brand = brand;
  return { doc: normalizePresentation(doc), summary: summarize(report) };
}

function summarize(r: ImportReport): ImportSummary {
  const list = (m: Map<string, number>) => [...m].map(([reason, count]) => ({ reason, count }));
  return {
    slides: r.slides, objects: r.objects, images: r.images, tables: r.tables, charts: r.charts, diagrams: r.diagrams, notes: r.notes,
    skipped: list(r.skipped), approximated: list(r.approximated),
  };
}
