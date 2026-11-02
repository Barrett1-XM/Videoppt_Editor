import type { Presentation } from '../../core/model/types';
import { assetRefs, serializeProject } from '../../core/io/projectFile';
import { loadedFontSheets, recordFontUse } from '../../engine';
import { bundleAssets } from '../storage/assetStore';
import { renderStills } from './stills';

/**
 * 离线放映文件：一个 .html 文件，双击用浏览器打开就能放映（有转场、动画、背景音乐、演讲者视图），
 * 不需要网络、不需要安装软件。适合比赛现场、会议室电脑这类不知道有没有网、能不能装软件的场合。
 *
 * 做法：把这个软件自己的代码和样式原样打进文件（所以放映效果和编辑器里完全一样），再附上文档、
 * 上传的音乐，以及用到的字（字体按字切片，只带这份演示里出现的字）。打开时启动代码发现文件里有文档，
 * 就直接进入放映界面（app/show）。
 */

/** 放映文件里文档数据所在的 <script> 的 id */
export const SHOW_DATA_ID = 'vppt-show';

/** 放映文件里的数据 */
export interface ShowFileData {
  version: 1;
  /** 字体：embedded = 文件里带了字体，online = 有网时在线加载，没网用系统字体 */
  fonts: 'embedded' | 'online';
  /** 工程文件的内容（文档 + 素材），和 .vppt.json 一样 */
  project: unknown;
}

export interface ShowFileOptions {
  /** 把用到的字体打进文件（大几 MB，但没网时字体也和编辑器里一样） */
  embedFonts: boolean;
  signal?: AbortSignal;
  onProgress?: (done: number, total: number) => void;
}

export const isShowFileSupported = () => !import.meta.env.DEV;

export async function exportShowFile(doc: Presentation, o: ShowFileOptions): Promise<Blob> {
  if (!isShowFileSupported()) throw new Error('开发模式下不能导出放映文件，请用构建好的版本（npm run build）。');
  if (!doc.slides.length) throw new Error('演示里还没有页面');
  const total = doc.slides.length + 2;

  // 1. 软件自己的代码和样式
  const app = await appCode();
  o.onProgress?.(1, total);

  // 2. 把每一页都画一遍（只画小图，很快），记下用到的字体和字重，只打包这些字体里出现过的字
  let fontCss = '';
  if (o.embedFonts) {
    const used = await recordFontUse(() =>
      renderStills(doc, { width: 320, height: 180, quality: 0.5, signal: o.signal, onProgress: (d) => o.onProgress?.(1 + d, total) }));
    fontCss = await embeddedFontCss(used, usedCharacters(doc), o.signal);
  }

  // 3. 文档和素材
  const assets = await bundleAssets(assetRefs(doc));
  const data: ShowFileData = { version: 1, fonts: o.embedFonts && fontCss ? 'embedded' : 'online', project: JSON.parse(serializeProject(doc, assets)) };
  o.onProgress?.(total, total);

  const html = '<!doctype html>\n<html lang="zh-CN">\n<head>\n<meta charset="UTF-8" />\n'
    + '<meta name="viewport" content="width=device-width, initial-scale=1.0" />\n'
    + `<title>${escapeHtml(doc.title || '演示')}</title>\n`
    + `<style>${app.css}</style>\n`
    + (fontCss ? `<style id="vppt-fonts">${fontCss}</style>\n` : '')
    + `<script type="application/json" id="${SHOW_DATA_ID}">${jsonForScript(data)}</script>\n`
    + `<script type="module">${scriptSafe(app.js)}</script>\n`
    + '</head>\n<body>\n<div id="root"></div>\n</body>\n</html>\n';
  return new Blob([html], { type: 'text/html' });
}

// ---------- 软件自己的代码 ----------

/**
 * 当前页面的脚本和样式：内联的直接取，外部文件按地址读回来。构建好的版本只有一个脚本（整个软件），
 * 页面所在的环境（例如在线预览）可能另外注入小脚本，所以只取最大的那个。
 */
async function appCode(): Promise<{ js: string; css: string }> {
  const scripts = Array.from(document.querySelectorAll<HTMLScriptElement>('script[type="module"]'));
  const codes = await Promise.all(scripts.map((s) => (s.src ? fetchText(s.src) : Promise.resolve(s.textContent ?? ''))));
  const js = codes.reduce((a, b) => (b.length > a.length ? b : a), '');
  if (!js.trim()) throw new Error('找不到软件的代码，没法生成放映文件');
  const styles = Array.from(document.querySelectorAll<HTMLStyleElement | HTMLLinkElement>('style, link[rel="stylesheet"]'))
    .filter((el) => !(el instanceof HTMLLinkElement && loadedFontSheets().some((s) => s.ownerNode === el)))
    .filter((el) => el.id !== 'vppt-fonts');
  const css = (await Promise.all(styles.map((el) => (el instanceof HTMLLinkElement ? fetchText(el.href) : Promise.resolve(el.textContent ?? ''))))).join('\n');
  return { js, css };
}

async function fetchText(url: string): Promise<string> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`读取 ${url} 失败（${res.status}）`);
  return res.text();
}

// ---------- 字体 ----------

/** 这份演示里出现的所有字（图片之类的 data URL 不算），加上效果里固定会画的数字和符号 */
export function usedCharacters(doc: Presentation): Set<number> {
  const text = JSON.stringify(doc, (_k, v) => (typeof v === 'string' && v.startsWith('data:') ? '' : v));
  const set = new Set<number>();
  for (const ch of text + '0123456789.,:%×+-¥$ /') set.add(ch.codePointAt(0)!);
  return set;
}

/** 解析 unicode-range（"U+4E00-9FFF, U+0025"），返回码点区间 */
export function parseUnicodeRange(range: string): [number, number][] {
  const out: [number, number][] = [];
  for (const part of range.split(',')) {
    const m = /U\+([0-9a-f?]+)(?:-([0-9a-f]+))?/i.exec(part.trim());
    if (!m) continue;
    if (m[1].includes('?')) {
      out.push([parseInt(m[1].replace(/\?/g, '0'), 16), parseInt(m[1].replace(/\?/g, 'f'), 16)]);
    } else {
      const lo = parseInt(m[1], 16);
      out.push([lo, m[2] ? parseInt(m[2], 16) : lo]);
    }
  }
  return out;
}

/** @font-face 的 font-weight（"400"、"bold"、可变字体的 "100 900"）是否包含用到的某个字重 */
export function weightMatches(value: string, weights: ReadonlySet<number>): boolean {
  const named: Record<string, number> = { normal: 400, bold: 700 };
  const [lo, hi = lo] = value.trim().split(/\s+/).map((v) => named[v] ?? Number(v));
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) return true; // 认不出：保守地带上
  for (const w of weights) if (w >= lo && w <= hi) return true;
  return false;
}

const covers = (ranges: [number, number][], chars: Set<number>) => {
  if (!ranges.length) return true; // 没写 unicode-range = 全部的字
  for (const c of chars) if (ranges.some(([lo, hi]) => c >= lo && c <= hi)) return true;
  return false;
};

/**
 * 页面上已加载的字体样式表里，这份演示用到的字体、字重、字的那些 @font-face：把字体文件下载下来，
 * 换成 data URL，得到一段可以直接放进 <style> 的 CSS。编辑器里预览过的其他字体不会带上。
 */
async function embeddedFontCss(used: ReadonlyMap<string, ReadonlySet<number>>, chars: Set<number>, signal?: AbortSignal): Promise<string> {
  const faces: { css: string; url: string }[] = [];
  for (const sheet of loadedFontSheets()) {
    let rules: CSSRuleList;
    try { rules = sheet.cssRules; } catch { continue; } // 跨域又没有 CORS 的样式表读不到，跳过（放映时用系统字体）
    for (const rule of Array.from(rules)) {
      if (!(rule instanceof CSSFontFaceRule)) continue;
      const weights = used.get(rule.style.getPropertyValue('font-family').trim().replace(/^["']|["']$/g, ''));
      if (!weights || !weightMatches(rule.style.getPropertyValue('font-weight') || '400', weights)) continue;
      const range = rule.style.getPropertyValue('unicode-range');
      if (!covers(parseUnicodeRange(range), chars)) continue;
      const src = rule.style.getPropertyValue('src');
      const url = /url\(\s*["']?([^"')]+)["']?\s*\)/.exec(src)?.[1];
      if (!url) continue;
      faces.push({ css: rule.cssText, url: new URL(url, sheet.href ?? location.href).href });
    }
  }
  const out: string[] = [];
  // 同时下载几个，快一些
  const queue = [...faces];
  await Promise.all(Array.from({ length: 6 }, async () => {
    for (let f = queue.shift(); f; f = queue.shift()) {
      if (signal?.aborted) throw new DOMException('已取消', 'AbortError');
      try {
        const res = await fetch(f.url);
        if (!res.ok) continue;
        const data = await toDataUrl(await res.blob(), 'font/woff2');
        out.push(f.css.replace(/src\s*:[^;]+;/, `src: url(${data}) format("woff2");`));
      } catch {
        // 某一片下载失败：那几个字放映时用系统字体，不影响别的
      }
    }
  }));
  return out.join('\n');
}

function toDataUrl(blob: Blob, fallbackType: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).replace(/^data:(application\/octet-stream)?;/, `data:${fallbackType};`));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

// ---------- 拼进 HTML 时的转义 ----------

/** 放进 <script type="application/json"> 的 JSON：把 < 写成 JSON 的 unicode 转义，不会提前结束 script 标签 */
export function jsonForScript(data: unknown): string {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}

/**
 * 内联脚本里的 </script 和 <!-- 会被 HTML 解析器误认。打包后的代码里它们只会出现在字符串和正则里，
 * 把 < 写成 \x3C，在字符串、模板字符串、正则里含义不变。
 */
export function scriptSafe(js: string): string {
  return js.replace(/<(\/script|!--)/gi, '\\x3C$1');
}

const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
