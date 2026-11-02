import type { Presentation } from './types';
import { SCHEMA_VERSION } from './types';
import { createId } from './ids';

/**
 * 文档版本迁移。旧版本存下来的工程文件、本地草稿，读入时一律先过这里升级到当前结构。
 * 规则：只增不改。每次改结构，在 STEPS 里加一步 "n → n+1"，永远不要改已有的步骤。
 */
type Raw = Record<string, unknown>;

const STEPS: Record<number, (d: Raw) => Raw> = {
  // v1（2026-10 首版）：{ title, accent, scenes: [{ id, type, duration, props }] }
  1: (d) => ({
    schemaVersion: 2,
    id: createId(),
    title: d.title,
    theme: { accent: d.accent },
    slides: ((d.scenes as Raw[]) ?? []).map((s) => ({ id: s.id, effect: s.type, duration: s.duration, props: s.props })),
  }),
  // v2 → v3（2026-10 布局层）：页面多了可选的 elements 字段，缺省即默认布局，旧数据不需要转换
  2: (d) => ({ ...d, schemaVersion: 3 }),
  // v3 → v4（2026-10 画面风格）：主题多了可选的 look、font 字段，缺省即原来的暗夜辉光和系统黑体
  3: (d) => ({ ...d, schemaVersion: 4 }),
  // v4 → v5（2026-10 版式）：页面多了可选的 variant、look；要点、团队、时间线、图表的条目从编号字段
  // （h1、d1……）改成数组，条数可变
  4: (d) => ({ ...d, schemaVersion: 5, slides: ((d.slides as Raw[]) ?? []).map(listsFromNumberedFields) }),
  // v5 → v6（2026-10 自由画布）：页面多了可选的 objects（自由元素），缺省即没有，旧数据不需要转换
  5: (d) => ({ ...d, schemaVersion: 6 }),
  // v6 → v7（2026-11 富文本、表格、图表、背景）：文本框和形状里的字从纯文字改成富文本（每行一段）；
  // 其他新增的字段都是可选的，缺省即原来的样子
  6: (d) => ({ ...d, schemaVersion: 7, slides: ((d.slides as Raw[]) ?? []).map(richTextObjects) }),
};

/** 纯文字 → 富文本：每行一段，没有格式（和 core/richtext 的 richFromPlain 相同，迁移步骤不依赖会变的代码） */
const plainToRich = (text: string) => text.split(/\r?\n/).map((line) => ({ runs: line ? [{ text: line }] : [] }));

function richTextObjects(slide: Raw): Raw {
  if (!Array.isArray(slide.objects)) return slide;
  const objects = (slide.objects as Raw[]).map((o) =>
    o && typeof o === 'object' && typeof o.text === 'string' && (o.kind === 'text' || o.kind === 'shape') ? { ...o, text: plainToRich(o.text) } : o);
  return { ...slide, objects };
}

/** 编号字段 → 数组。末尾整条为空的条目去掉（旧的大纲导入会留下空的第 3 条），由校验补足最少条数 */
function numbered(props: Raw, count: number, fields: Record<string, string>): Raw[] {
  const items = Array.from({ length: count }, (_, i) =>
    Object.fromEntries(Object.entries(fields).map(([to, from]) => [to, props[`${from}${i + 1}`] ?? ''])));
  while (items.length && Object.values(items[items.length - 1]).every((v) => v === '')) items.pop();
  return items;
}

function listsFromNumberedFields(slide: Raw): Raw {
  const props = (slide.props ?? {}) as Raw;
  const split = (v: unknown) => String(v ?? '').split(/[,，、;；\s]+/).map((x) => x.trim()).filter(Boolean);
  switch (slide.effect) {
    case 'bullets': return { ...slide, props: { title: props.title, items: numbered(props, 3, { head: 'h', desc: 'd' }) } };
    case 'team': return { ...slide, props: { title: props.title, members: numbered(props, 3, { photo: 'photo', name: 'name', role: 'role' }) } };
    case 'timeline': return { ...slide, props: { title: props.title, milestones: numbered(props, 4, { date: 'date', text: 'text' }) } };
    case 'chart': {
      // 和旧版图表的解析规则一致：以数值个数为准，最多 6 个，缺的名称补空，非数字和负数按 0
      const labels = split(props.labels);
      const data = split(props.values).slice(0, 6).map((v, i) => {
        const n = Number(v.replace(/[^\d.\-]/g, ''));
        return { label: labels[i] ?? '', value: Number.isFinite(n) && n > 0 ? n : 0 };
      });
      return { ...slide, props: { title: props.title, chartType: props.chartType, unit: props.unit, data } };
    }
    default: return slide;
  }
}

export class MigrationError extends Error {}

export function detectVersion(d: Raw): number {
  if (typeof d.schemaVersion === 'number') return d.schemaVersion;
  if (Array.isArray(d.scenes)) return 1;
  throw new MigrationError('无法识别的文件格式');
}

export function migrate(input: unknown): Presentation {
  if (!input || typeof input !== 'object') throw new MigrationError('文件内容为空或不是对象');
  let d = input as Raw;
  let v = detectVersion(d);
  if (v > SCHEMA_VERSION) throw new MigrationError('这个文件来自更新版本的软件，请升级后再打开');
  while (v < SCHEMA_VERSION) {
    const step = STEPS[v];
    if (!step) throw new MigrationError(`缺少从 v${v} 升级的步骤`);
    d = step(d);
    v = detectVersion(d);
  }
  return d as unknown as Presentation;
}
