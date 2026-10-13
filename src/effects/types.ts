import type { EffectMeta } from '../core/effects/types';
import type { EffectRenderer } from '../engine/types';

/**
 * 效果插件 = 元数据（给编辑器/文档层用）+ 渲染器（给引擎用）。
 * 新增一个效果：在 effects/ 下建一个文件夹（meta.ts + render.ts + index.ts），
 * 然后加进 effects/index.ts 的 BUILTIN_EFFECTS。其他地方都不需要改。
 */
export interface EffectPlugin {
  meta: EffectMeta;
  render: EffectRenderer;
}
