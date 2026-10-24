// 生成图标库数据：npm run icons
//
// 图标来自 Lucide（lucide-static，ISC 许可证，可免费商用）。挑哪些图标、中文名和分类写在同目录的 icons.json，
// 这个脚本把它们的 SVG 元素统一转成路径字符串，写进 src/core/icons/data.generated.ts（纯数据，核心层可以直接用），
// 并把许可证原文复制到 src/core/icons/LICENSE.lucide.txt。生成的文件要提交进仓库，运行时不依赖 lucide。
import { copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const pkgDir = dirname(require.resolve('lucide-static/package.json'));
const version = JSON.parse(readFileSync(join(pkgDir, 'package.json'), 'utf8')).version;
const nodes = JSON.parse(readFileSync(join(pkgDir, 'icon-nodes.json'), 'utf8'));
const spec = JSON.parse(readFileSync(join(here, 'icons.json'), 'utf8'));
const outDir = resolve(here, '../../src/core/icons');

const num = (v) => Number(v ?? 0);
const fmt = (v) => String(Math.round(v * 1000) / 1000);

function ellipsePath(cx, cy, rx, ry) {
  return `M${fmt(cx - rx)} ${fmt(cy)}A${fmt(rx)} ${fmt(ry)} 0 1 0 ${fmt(cx + rx)} ${fmt(cy)}A${fmt(rx)} ${fmt(ry)} 0 1 0 ${fmt(cx - rx)} ${fmt(cy)}Z`;
}

function rectPath(a) {
  const x = num(a.x), y = num(a.y), w = num(a.width), h = num(a.height);
  const r = Math.min(num(a.rx ?? a.ry), w / 2, h / 2);
  if (!r) return `M${fmt(x)} ${fmt(y)}H${fmt(x + w)}V${fmt(y + h)}H${fmt(x)}Z`;
  const arc = (ex, ey) => `A${fmt(r)} ${fmt(r)} 0 0 1 ${fmt(ex)} ${fmt(ey)}`;
  return `M${fmt(x + r)} ${fmt(y)}H${fmt(x + w - r)}${arc(x + w, y + r)}V${fmt(y + h - r)}${arc(x + w - r, y + h)}`
    + `H${fmt(x + r)}${arc(x, y + h - r)}V${fmt(y + r)}${arc(x + r, y)}Z`;
}

function pointsPath(points, close) {
  const n = String(points).trim().split(/[\s,]+/).map(Number);
  let d = '';
  for (let i = 0; i + 1 < n.length; i += 2) d += `${i ? 'L' : 'M'}${fmt(n[i])} ${fmt(n[i + 1])}`;
  return close ? d + 'Z' : d;
}

/** 一个 SVG 元素 → 路径字符串 */
function toPath([tag, a]) {
  switch (tag) {
    case 'path': return a.d;
    case 'circle': return ellipsePath(num(a.cx), num(a.cy), num(a.r), num(a.r));
    case 'ellipse': return ellipsePath(num(a.cx), num(a.cy), num(a.rx), num(a.ry));
    case 'rect': return rectPath(a);
    case 'line': return `M${fmt(num(a.x1))} ${fmt(num(a.y1))}L${fmt(num(a.x2))} ${fmt(num(a.y2))}`;
    case 'polyline': return pointsPath(a.points, false);
    case 'polygon': return pointsPath(a.points, true);
    default: throw new Error(`不支持的 SVG 元素：${tag}`);
  }
}

const categories = new Set(spec.categories.map((c) => c.id));
const seen = new Set();
const icons = spec.icons.map(([category, id, label]) => {
  if (!categories.has(category)) throw new Error(`图标 ${id} 的分类 ${category} 不存在`);
  if (seen.has(id)) throw new Error(`图标 ${id} 重复`);
  seen.add(id);
  const node = nodes[id];
  if (!node) throw new Error(`Lucide ${version} 里没有图标 ${id}`);
  return { id, label, category, paths: node.map(toPath) };
});

const lines = (list) => `[\n${list.map((x) => '  ' + JSON.stringify(x)).join(',\n')},\n]`;
const body = `// 由 scripts/icons/build-icons.mjs 生成（npm run icons），不要手改。
// 图标来自 Lucide ${version}（https://lucide.dev），ISC 许可证，许可证原文见同目录 LICENSE.lucide.txt。
// 坐标是 24 × 24 的画布，线宽 2，圆头圆角。

export const ICON_CATEGORIES: readonly { id: string; label: string }[] = ${lines(spec.categories)};

export const ICON_DATA: readonly { id: string; label: string; category: string; paths: readonly string[] }[] = ${lines(icons)};
`;
writeFileSync(join(outDir, 'data.generated.ts'), body);
copyFileSync(join(pkgDir, 'LICENSE'), join(outDir, 'LICENSE.lucide.txt'));
console.log(`已生成 ${icons.length} 个图标（Lucide ${version}）`);
