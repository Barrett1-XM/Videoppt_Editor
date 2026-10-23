import type { TemplateDef } from './types';

/** 模板目录：内置模板在启动时登记（见 src/templates），以后的在线模板商店也走这个入口 */
const templates = new Map<string, TemplateDef>();

export const TemplateCatalog = {
  register(t: TemplateDef) { templates.set(t.id, t); },
  get(id: string | undefined): TemplateDef | undefined { return id ? templates.get(id) : undefined; },
  list(): TemplateDef[] { return [...templates.values()]; },
};
