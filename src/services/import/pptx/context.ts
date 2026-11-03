import type { ObjectBase } from '../../../core/model/types';
import type { PptxPackage } from './package';
import type { PageMapper } from './geometry';
import { ThemeColors, readColor, type Rgba } from './colors';
import { child, kids, path, type XNode } from './xml';

/**
 * 读一页时要用到的上下文：主题颜色和字体、这一页的版式和母版、页面坐标换算，以及导入报告。
 */

/** 主题字体：标题（major）和正文（minor），各有西文（latin）和中文（ea） */
export interface ThemeFonts {
  major: { latin?: string; ea?: string };
  minor: { latin?: string; ea?: string };
}

export function readThemeFonts(theme: XNode | undefined): ThemeFonts {
  const scheme = path(theme, 'a:themeElements/a:fontScheme');
  const pick = (n: XNode | undefined) => {
    const ea = child(n, 'a:ea')?.attrs.typeface || undefined;
    // 主题里中文字体常常留空，按 a:font script="Hans" 补
    const hans = kids(n, 'a:font').find((f) => f.attrs.script === 'Hans')?.attrs.typeface;
    return { latin: child(n, 'a:latin')?.attrs.typeface || undefined, ea: ea ?? hans };
  };
  return { major: pick(child(scheme, 'a:majorFont')), minor: pick(child(scheme, 'a:minorFont')) };
}

/** 导入报告：导入了什么、哪些东西没法导入（给用户看） */
export class ImportReport {
  slides = 0;
  objects = 0;
  images = 0;
  tables = 0;
  charts = 0;
  diagrams = 0;
  notes = 0;
  /** 没导入的东西：原因 → 次数 */
  readonly skipped = new Map<string, number>();
  /** 近似处理的东西：原因 → 次数（例如自定义形状换成了矩形） */
  readonly approximated = new Map<string, number>();

  skip(reason: string) {
    this.skipped.set(reason, (this.skipped.get(reason) ?? 0) + 1);
  }

  approximate(reason: string) {
    this.approximated.set(reason, (this.approximated.get(reason) ?? 0) + 1);
  }
}

/** 一个母版（含主题）：同一个母版下的所有页共用 */
export interface MasterScope {
  path: string;
  xml: XNode | undefined;
  theme: ThemeColors;
  fonts: ThemeFonts;
}

export function readMaster(pkg: PptxPackage, masterPath: string): MasterScope {
  const xml = pkg.xml(masterPath);
  const themePath = pkg.relOfType(masterPath, 'theme');
  const themeXml = themePath ? pkg.xml(themePath) : undefined;
  return { path: masterPath, xml, theme: ThemeColors.read(pkg, themePath, xml), fonts: readThemeFonts(themeXml) };
}

/** 读一页需要的全部上下文 */
export interface SlideScope {
  pkg: PptxPackage;
  page: PageMapper;
  report: ImportReport;
  master: MasterScope;
  /** 演示文稿的缺省文字样式（presentation.xml 的 defaultTextStyle） */
  defaultTextStyle: XNode | undefined;
  /** 版式部件 */
  layoutPath?: string;
  layout?: XNode;
  /** 正在读的部件（幻灯片、版式或母版本身），图片、图表的关系从它找 */
  part: string;
  /** 图片字节 → data URL（可以在这里缩小图片） */
  image(bytes: Uint8Array, mime: string): Promise<string | undefined>;
}

/** 形状 p:style 里某个引用（fillRef、lnRef、fontRef）带的颜色 */
export function styleRef(sp: XNode | undefined, ref: 'a:fillRef' | 'a:lnRef' | 'a:fontRef' | 'a:effectRef', s: SlideScope): { idx: number; color?: Rgba } | undefined {
  const r = path(sp, `p:style/${ref}`);
  if (!r) return undefined;
  const idx = ref === 'a:fontRef' ? (r.attrs.idx === 'major' ? 1 : 2) : Number(r.attrs.idx ?? 0);
  return { idx, color: readColor(r.children[0], s.master.theme) };
}

/** 读出来的元素共有的部分：id、中心、宽度、旋转、隐藏 */
export type ObjectStart = Pick<ObjectBase, 'id' | 'x' | 'y' | 'w' | 'rotation' | 'hidden'>;
