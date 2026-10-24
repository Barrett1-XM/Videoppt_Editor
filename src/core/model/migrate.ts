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
};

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
