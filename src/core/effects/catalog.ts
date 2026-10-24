import type { Slide } from '../model/types';
import { elementsOf, type EffectMeta, type ElementDef } from './types';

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

/** 一页实际有哪些元素（按版式筛选、列表按条数展开）。编辑器列元素、画框、时间轴都用它 */
export function slideElements(slide: Pick<Slide, 'effect' | 'props' | 'variant'>): ElementDef[] {
  return elementsOf(EffectCatalog.require(slide.effect), slide.props, slide.variant);
}
