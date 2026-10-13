import type { Presentation } from '../model/types';
import { migrate } from '../model/migrate';
import { normalizePresentation } from '../model/validate';

/** 工程文件（.vppt.json）的读写。所有外部来源的文档都走 parseProject：迁移 → 校验修复。 */

export const PROJECT_EXTENSION = '.vppt.json';

export function serializeProject(doc: Presentation): string {
  return JSON.stringify(doc, null, 2);
}

export function parseProject(text: string): Presentation {
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { throw new Error('文件不是有效的 JSON'); }
  return normalizePresentation(migrate(raw));
}

/** 解析一个已经是对象的文档（例如本地草稿） */
export function loadProject(raw: unknown): Presentation {
  return normalizePresentation(migrate(raw));
}
