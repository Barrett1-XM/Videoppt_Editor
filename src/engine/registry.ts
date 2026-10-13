import type { EffectRenderer } from './types';

/** 渲染器登记表：效果类型 → 渲染实现 */
const renderers = new Map<string, EffectRenderer>();

export const RendererRegistry = {
  register(r: EffectRenderer) { renderers.set(r.type, r); },
  get(type: string) { return renderers.get(type); },
  require(type: string) {
    const r = renderers.get(type);
    if (!r) throw new Error(`没有登记渲染器：${type}`);
    return r;
  },
};
