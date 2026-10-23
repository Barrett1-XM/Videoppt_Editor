import { registerEffectMetas } from '../src/effects/metas';
import { registerTemplates } from '../src/templates';

// 单元测试只需要效果的元数据，不加载 Three.js 渲染器
registerEffectMetas();
registerTemplates();
