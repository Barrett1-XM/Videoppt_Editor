/**
 * 把字体目录里的网络字体下载到本地，做成可以自建部署的字体文件夹。
 *
 *   npm run fonts                 # 下载到 public/fonts/（构建时会一起放进 dist/fonts/）
 *   npm run fonts -- some/dir     # 下载到别的文件夹
 *
 * 产出：每个字体一个样式表 `<字体 id>.css`，字体切片放在 `<字体 id>/` 里。样式表里是相对地址，
 * 所以整个文件夹放到哪里都能用（同域名、CDN、对象存储）；部署后把 VITE_FONT_BASE 设成这个文件夹的地址。
 * 字体都是 SIL OFL 开源字体，可以自由分发。详见 docs/FONTS.md。
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { FONTS, type FontDef } from '../../src/core/fonts/catalog';

/** 用新版 Chrome 的身份请求，Google 才会返回 woff2 和按字切片的样式表 */
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36';
const CONCURRENCY = 8;

const outDir = resolve(process.argv[2] ?? 'public/fonts');

async function get(url: string): Promise<Response> {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA } });
      if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
      return res;
    } catch (err) {
      if (attempt >= 4) throw new Error(`下载失败：${url}（${(err as Error).message}）`);
      await new Promise((r) => setTimeout(r, 1000 * 2 ** attempt));
    }
  }
}

/** 并发跑一组任务，最多同时 n 个 */
async function pool<T>(items: readonly T[], n: number, job: (item: T) => Promise<void>) {
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (next < items.length) await job(items[next++]);
  }));
}

async function fetchFont(def: FontDef): Promise<{ files: number; bytes: number }> {
  const css = await (await get(`https://fonts.googleapis.com/css2?family=${def.source}&display=swap`)).text();
  const urls = [...new Set([...css.matchAll(/url\((https:[^)]+)\)/g)].map((m) => m[1]))];
  await mkdir(join(outDir, def.id), { recursive: true });
  const names = new Map(urls.map((u, i) => [u, `${def.id}/${String(i).padStart(3, '0')}.woff2`]));
  let bytes = 0;
  await pool(urls, CONCURRENCY, async (url) => {
    const data = new Uint8Array(await (await get(url)).arrayBuffer());
    bytes += data.byteLength;
    await writeFile(join(outDir, names.get(url)!), data);
  });
  const local = css.replace(/url\((https:[^)]+)\)/g, (_, u: string) => `url(${names.get(u)})`);
  await writeFile(join(outDir, `${def.id}.css`), `/* ${def.label}（${def.family}），SIL Open Font License 1.1 */\n${local}`);
  return { files: urls.length, bytes };
}

const web = FONTS.filter((f) => f.source);
console.log(`下载 ${web.length} 个字体到 ${outDir}`);
await mkdir(outDir, { recursive: true });
for (const def of web) {
  const { files, bytes } = await fetchFont(def);
  console.log(`  ${def.label}：${files} 个切片，${(bytes / 1024 / 1024).toFixed(1)} MB`);
}
console.log('完成。部署后把 VITE_FONT_BASE 设成这个文件夹的地址（同域名部署用 /fonts）。');
