// 依赖方向检查：保证分层不被慢慢破坏。`npm run check` 会运行它。
//   core     → 只能依赖 core（不能碰 React / Three.js / 浏览器界面）
//   engine   → core、three
//   effects  → core、engine、three
//   templates→ 只能依赖 core（模板是纯数据）
//   services → core、engine、第三方编码库（不能依赖界面）
//   app      → 都可以
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve, dirname } from 'node:path';

const ROOT = resolve('src');
const RULES = {
  core: { layers: ['core'], packages: [] },
  engine: { layers: ['core', 'engine'], packages: ['three'] },
  effects: { layers: ['core', 'engine', 'effects'], packages: ['three'] },
  templates: { layers: ['core', 'templates'], packages: [] },
  services: { layers: ['core', 'engine', 'services'], packages: ['mp4-muxer', 'webm-muxer'] },
  app: null,
};

const files = [];
const walk = (d) => readdirSync(d).forEach((f) => {
  const p = join(d, f);
  if (statSync(p).isDirectory()) walk(p);
  else if (/\.(ts|tsx)$/.test(f)) files.push(p);
});
walk(ROOT);

const errors = [];
for (const file of files) {
  const layer = relative(ROOT, file).split(/[\\/]/)[0];
  const rule = RULES[layer];
  if (rule === undefined) { errors.push(`${relative('.', file)}：不属于任何层（src 下只允许 ${Object.keys(RULES).join('/')}）`); continue; }
  if (rule === null) continue;
  const src = readFileSync(file, 'utf8');
  for (const m of src.matchAll(/(?:import|export)[^'"]*?from\s+['"]([^'"]+)['"]/g)) {
    const spec = m[1];
    if (spec.startsWith('.')) {
      const target = relative(ROOT, resolve(dirname(file), spec)).split(/[\\/]/)[0];
      if (!rule.layers.includes(target)) errors.push(`${relative('.', file)}：${layer} 层不能依赖 ${target} 层（${spec}）`);
    } else {
      const pkg = spec.startsWith('@') ? spec.split('/').slice(0, 2).join('/') : spec.split('/')[0];
      if (!rule.packages.includes(pkg)) errors.push(`${relative('.', file)}：${layer} 层不能依赖第三方包 ${pkg}`);
    }
  }
}
if (errors.length) { console.error('分层检查失败：\n' + errors.join('\n')); process.exit(1); }
console.log(`分层检查通过（${files.length} 个文件）`);
