import type { FontDef } from '../core/fonts/catalog';

/**
 * 网络字体加载。
 *
 * 字体样式表可以有好几个来源，按顺序试：前一个加载失败或超时就换下一个，全部不行就用系统字体。
 * 来源只是"这个字体的样式表在哪个地址"，样式表里按字切片（unicode-range），浏览器只下载用到的字。
 *
 * - 自建（推荐上线国内时用）：`npm run fonts` 把字体切片下载到 public/fonts/，和网页一起部署，
 *   或者把这个文件夹传到任何 CDN / 对象存储，见 docs/FONTS.md。
 * - 和 Google Fonts css2 接口格式相同的镜像。
 * - Google Fonts（缺省，国内访问不稳定）。
 *
 * 用哪些来源由启动代码决定（app/bootstrap.ts 按构建时的环境变量设置），引擎不关心。
 */
export interface FontSource {
  /** 给人看的名字（出问题时排查用） */
  name: string;
  /** 这个字体的样式表地址；这个来源没有这个字体时返回 null */
  css(def: FontDef): string | null;
}

/** Google Fonts css2 接口格式的来源（Google 本身，或格式相同的镜像） */
export function css2Source(name: string, origin: string): FontSource {
  const base = origin.replace(/\/+$/, '');
  return { name, css: (def) => (def.source ? `${base}/css2?family=${def.source}&display=swap` : null) };
}

/** 自建：base 下面每个字体一个样式表 `<字体 id>.css`（scripts/fonts/fetch-fonts.ts 生成的布局） */
export function selfHostedSource(base: string): FontSource {
  const root = base.replace(/\/+$/, '');
  return { name: `自建（${root}）`, css: (def) => (def.source ? `${root}/${def.id}.css` : null) };
}

export const GOOGLE_FONTS = css2Source('Google Fonts', 'https://fonts.googleapis.com');

let sources: readonly FontSource[] = [GOOGLE_FONTS];

/** 字体样式表的 <link> 上的标记：导出离线放映文件时据此找出字体的 @font-face 规则 */
const FONT_LINK_ATTR = 'data-vppt-font';

/**
 * 字体已经内嵌在页面里（离线放映文件里的 @font-face，字体文件是 data URL）：不再下载样式表，
 * 直接让浏览器加载需要的字。
 */
let embedded = false;
const EMBEDDED: FontSource = { name: '内嵌', css: () => null };

export function preferEmbeddedFonts() {
  embedded = true;
  sheets.clear();
}

/** 正在记录哪些字体、字重被用到（family → 字重）；null = 没在记录 */
let usage: Map<string, Set<number>> | null = null;

/**
 * 运行 run，同时记下这期间画面要求加载的字体和字重。导出离线放映文件时用：把每一页画一遍，
 * 就知道这份演示真正用到哪些字体，只打包这些。
 */
export async function recordFontUse(run: () => Promise<unknown>): Promise<Map<string, Set<number>>> {
  const used = new Map<string, Set<number>>();
  usage = used;
  try {
    await run();
  } finally {
    usage = null;
  }
  return used;
}

/** 页面上已经加载的字体样式表（导出离线放映文件时读取里面的 @font-face） */
export function loadedFontSheets(): CSSStyleSheet[] {
  return Array.from(document.styleSheets).filter((s) => s.ownerNode instanceof HTMLLinkElement && s.ownerNode.hasAttribute(FONT_LINK_ATTR));
}

/** 换字体来源（按顺序试）。要在加载任何字体之前调用 */
export function setFontSources(list: readonly FontSource[]) {
  sources = list.length ? list : [GOOGLE_FONTS];
  sheets.clear();
}

/** 一个来源的样式表最多等这么久（毫秒），超时就换下一个来源 */
const SHEET_TIMEOUT = 3000;
/** 等字体最多等这么久（毫秒）。超时就用系统字体先画，不让离线或网络慢时整页卡住 */
const FONT_TIMEOUT = 5000;

/** 效果里写死的文字（占位提示、图表合计）和数字，也要确保有字形 */
const ALWAYS_GLYPHS = '0123456789.,:%×+-¥$ 合计在右侧上传产品图';

/** 每个字体的样式表加载结果：用上了哪个来源（null = 都失败了） */
const sheets = new Map<string, Promise<FontSource | null>>();

/** 插入一个样式表，加载成功返回 true；失败或超时返回 false 并把它拿掉 */
function addSheet(href: string): Promise<boolean> {
  return new Promise((resolve) => {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = href;
    link.crossOrigin = 'anonymous'; // 离线放映文件要读样式表里的规则，跨域的样式表必须这样加载
    link.setAttribute(FONT_LINK_ATTR, '');
    let done = false;
    const finish = (ok: boolean) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      if (!ok) link.remove();
      resolve(ok);
    };
    const timer = setTimeout(() => finish(false), SHEET_TIMEOUT);
    link.onload = () => finish(true);
    link.onerror = () => finish(false);
    document.head.appendChild(link);
  });
}

function loadSheet(def: FontDef): Promise<FontSource | null> {
  let p = sheets.get(def.id);
  if (!p) {
    p = embedded ? Promise.resolve(EMBEDDED) : (async () => {
      for (const source of sources) {
        const href = source.css(def);
        if (href && (await addSheet(href))) return source;
      }
      return null; // 都不行：用系统字体，不报错
    })();
    sheets.set(def.id, p);
  }
  return p;
}

const withTimeout = (p: Promise<unknown>) =>
  Promise.race([p.catch(() => {}), new Promise((r) => setTimeout(r, FONT_TIMEOUT))]);

/**
 * 确保这些字体里 text 用到的字已经下载好，之后画进贴图的就是正确的字体。
 * 每个效果在加载时只画一次文字贴图，所以必须在建场景之前等字体。
 */
export async function ensureFonts(fonts: { def: FontDef; weight: number }[], text: string) {
  const sample = text + ALWAYS_GLYPHS;
  const jobs = fonts
    .filter((f) => f.def.family && f.def.source)
    .map(async ({ def, weight }) => {
      if (usage && def.family) {
        const weights = usage.get(def.family) ?? new Set<number>();
        usage.set(def.family, weights.add(weight));
      }
      if (!(await loadSheet(def))) return;
      if (document.fonts?.load) await document.fonts.load(`${weight} 64px "${def.family}"`, sample);
    });
  if (jobs.length) await withTimeout(Promise.all(jobs));
}
