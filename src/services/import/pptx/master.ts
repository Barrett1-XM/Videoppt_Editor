import type { AspectId, BrandKit, SlideBackground, SlideMaster } from '../../../core/model/types';
import type { LookTone } from '../../../core/looks/catalog';
import { aspectInfo, DEFAULT_ASPECT, stageFrame } from '../../../core/layout/aspect';
import { normalizeMaster } from '../../../core/model/validate';
import { ImportReport, readMaster } from './context';
import { IDENTITY, PageMapper } from './geometry';
import { readTree } from './shapes';
import { readBackground } from './slide';
import { brandFromMaster, logoOf } from './brand';
import { ImportError, openPackage, toDataUrl } from './PptxImporter';
import { luminance } from './colors';
import { path } from './xml';

/**
 * 只导入 PowerPoint 的母版和品牌（"用公司的 PPT 模板"）：不要页面内容，只要
 * 母版上的装饰（Logo、色条、角标）和母版背景 → 我们的母版；主题配色和标题字体 → 品牌套件，最小的那张母版图片当 Logo。
 * 按当前演示的画面比例摆放（比例不同时居中、等比缩放，和导入整份演示一样）。
 */

export interface PptxMasterImport {
  brand?: BrandKit;
  /** 母版装饰（不含背景） */
  master?: SlideMaster;
  /** 母版装饰有几个元素 */
  objects: number;
  /** 母版背景和它的深浅（和现在的画面风格深浅不同时，文字颜色、光效要跟着换）；plain = PowerPoint 缺省的白底 */
  background?: { value: SlideBackground; tone: LookTone; plain: boolean };
}

/** PowerPoint 缺省的纯白背景：算不上品牌的一部分，缺省不导入 */
const isPlainWhite = (bg: SlideBackground) => bg.kind === 'color' && /^#f[a-f0-9]f[a-f0-9]f[a-f0-9]$/i.test(bg.color);

export async function importPptxMaster(bytes: Uint8Array, fileName: string, o: { aspect?: AspectId; image?: (bytes: Uint8Array, mime: string) => Promise<string | undefined> } = {}): Promise<PptxMasterImport> {
  const pkg = await openPackage(bytes);
  const { cx, cy } = pkg.slideSize();
  const ratio = aspectInfo(o.aspect ?? DEFAULT_ASPECT).ratio;
  const page = new PageMapper(cx, cy, ratio);
  // 第一页用的母版；没有页面时用演示文稿的第一个母版
  const first = pkg.slidePaths()[0];
  const layoutPath = first ? pkg.relOfType(first, 'slideLayout') : undefined;
  const masterPath = (layoutPath && pkg.relOfType(layoutPath, 'slideMaster')) || pkg.relOfType(pkg.presentationPath, 'slideMaster');
  if (!masterPath) throw new ImportError('这个文件里没有母版。');
  const master = readMaster(pkg, masterPath);
  const scope = {
    pkg, page, report: new ImportReport(), master, part: masterPath,
    defaultTextStyle: path(pkg.xml(pkg.presentationPath), 'p:defaultTextStyle'),
    image: o.image ?? (async (b: Uint8Array, mime: string) => toDataUrl(b, mime)),
  };
  const decor = await readTree(path(master.xml, 'p:cSld/p:spTree'), scope, IDENTITY, { decorOnly: true });
  const bg = path(master.xml, 'p:cSld/p:bg') ? await readBackground([{ path: masterPath, xml: master.xml }], scope) : undefined;
  const frame = stageFrame(ratio);
  const name = fileName.replace(/\.[^.]+$/, '').trim() || undefined;
  const brand = brandFromMaster(master, name, logoOf(decor, frame.w * frame.h));
  const result = normalizeMaster({ objects: decor });
  const background = bg && normalizeMaster({ background: bg.background })?.background;
  return {
    brand, master: result, objects: result?.objects?.length ?? 0,
    background: background && { value: background, tone: bg.tone && luminance(bg.tone) < 0.45 ? 'dark' : 'light', plain: isPlainWhite(background) },
  };
}
