import type { EffectMeta } from './types';

/**
 * 效果目录：全局登记所有可用效果的元数据。
 * 内置效果在启动时登记（见 src/effects/index.ts），以后的第三方/付费效果包也走同一个入口。
 */
const metas = new Map<string, EffectMeta>();

export const EffectCatalog = {
  register(meta: EffectMeta) {
    metas.set(meta.type, meta);
  },
  get(type: string): EffectMeta | undefined {
    return metas.get(type);
  },
  require(type: string): EffectMeta {
    const m = metas.get(type);
    if (!m) throw new Error(`未知效果：${type}`);
    return m;
  },
  has(type: string) {
    return metas.has(type);
  },
  list(): EffectMeta[] {
    return [...metas.values()];
  },
};
