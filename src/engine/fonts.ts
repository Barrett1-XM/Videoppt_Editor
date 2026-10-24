import type { FontDef } from '../core/fonts/catalog';

/**
 * 网络字体加载。字体样式表默认来自 Google Fonts（按字切片，只下载用到的字）；
 * 上线到国内时用 setFontSource 换成自建或国内镜像的地址，接口格式相同。
 */
let cssUrl = (families: string) => `https://fonts.googleapis.com/css2?family=${families}&display=swap`;

/** 换字体样式表的来源（参数是 FontDef.source，返回样式表地址） */
export function setFontSource(build: (families: string) => string) {
  cssUrl = build;
}

/** 等字体最多等这么久（毫秒）。超时就用系统字体先画，不让离线或网络慢时整页卡住 */
const FONT_TIMEOUT = 5000;

/** 效果里写死的文字（占位提示、图表合计）和数字，也要确保有字形 */
const ALWAYS_GLYPHS = '0123456789.,:%×+-¥$ 合计在右侧上传产品图';

const sheets = new Map<string, Promise<void>>();

function loadSheet(source: string): Promise<void> {
  let p = sheets.get(source);
  if (!p) {
    p = new Promise<void>((resolve) => {
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = cssUrl(source);
      link.onload = () => resolve();
      link.onerror = () => resolve(); // 加载失败就用系统字体，不报错
      document.head.appendChild(link);
    });
    sheets.set(source, p);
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
      await loadSheet(def.source!);
      if (document.fonts?.load) await document.fonts.load(`${weight} 64px "${def.family}"`, sample);
    });
  if (jobs.length) await withTimeout(Promise.all(jobs));
}
