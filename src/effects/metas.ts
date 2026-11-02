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
import { meta as section } from './section/meta';
import { meta as imagetext } from './imagetext/meta';
import { meta as photo } from './photo/meta';
import { meta as stats } from './stats/meta';
import { meta as quote } from './quote/meta';
import { meta as pricing } from './pricing/meta';
import { meta as contact } from './contact/meta';
import { meta as blank } from './blank/meta';
import { meta as device } from './device/meta';
import { meta as product } from './product/meta';
import { meta as headline } from './headline/meta';

/** 顺序和 BUILTIN_EFFECTS 一致 */
export const BUILTIN_METAS = [
  title, headline, section, reveal, device, product, imagetext, photo, number, stats, bullets, team, timeline, compare, chart, quote, pricing, contact, outro, blank,
];

export function registerEffectMetas() {
  for (const m of BUILTIN_METAS) EffectCatalog.register(m);
}
