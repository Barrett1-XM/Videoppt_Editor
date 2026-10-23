import { EffectCatalog } from '../core/effects/catalog';
import { meta as title } from './title/meta';
import { meta as reveal } from './reveal/meta';
import { meta as number } from './number/meta';
import { meta as bullets } from './bullets/meta';
import { meta as compare } from './compare/meta';
import { meta as team } from './team/meta';
import { meta as timeline } from './timeline/meta';
import { meta as chart } from './chart/meta';
import { meta as outro } from './outro/meta';

export const BUILTIN_METAS = [title, reveal, number, bullets, team, timeline, compare, chart, outro];

export function registerEffectMetas() {
  for (const m of BUILTIN_METAS) EffectCatalog.register(m);
}
