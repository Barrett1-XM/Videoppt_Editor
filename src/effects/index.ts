import { EffectCatalog } from '../core/effects/catalog';
import { RendererRegistry } from '../engine/registry';
import type { EffectPlugin } from './types';
import { titleEffect } from './title';
import { revealEffect } from './reveal';
import { numberEffect } from './number';
import { bulletsEffect } from './bullets';
import { compareEffect } from './compare';
import { teamEffect } from './team';
import { timelineEffect } from './timeline';
import { chartEffect } from './chart';
import { outroEffect } from './outro';
import { sectionEffect } from './section';
import { imagetextEffect } from './imagetext';
import { photoEffect } from './photo';
import { statsEffect } from './stats';
import { quoteEffect } from './quote';
import { pricingEffect } from './pricing';
import { contactEffect } from './contact';
import { blankEffect } from './blank';
import { deviceEffect } from './device';
import { productEffect } from './product';
import { headlineEffect } from './headline';

/** 内置效果，顺序就是编辑器里的显示顺序 */
export const BUILTIN_EFFECTS: EffectPlugin[] = [
  titleEffect, headlineEffect, sectionEffect, revealEffect, deviceEffect, productEffect, imagetextEffect, photoEffect, numberEffect, statsEffect, bulletsEffect,
  teamEffect, timelineEffect, compareEffect, chartEffect, quoteEffect, pricingEffect, contactEffect, outroEffect, blankEffect,
];

/** 把效果登记到文档层（元数据）和引擎（渲染器）。启动时调用一次。 */
export function registerEffects(plugins: EffectPlugin[] = BUILTIN_EFFECTS) {
  for (const p of plugins) {
    if (p.meta.type !== p.render.type) throw new Error(`效果 ${p.meta.type} 的元数据和渲染器类型不一致`);
    EffectCatalog.register(p.meta);
    RendererRegistry.register(p.render);
  }
}

/** 只登记元数据（单元测试、未来的服务端用，不需要 Three.js 渲染） */
export { registerEffectMetas } from './metas';
