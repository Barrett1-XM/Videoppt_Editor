import { replaceSlide } from '../../core/commands';
import { EffectCatalog } from '../../core/effects/catalog';
import { deckAspect, stageFrame } from '../../core/layout/aspect';
import { findSlide } from '../../core/model/queries';
import { objectIdOf } from '../../core/objects/items';
import { detachSlide, type DetachResult, type StageRect } from '../../core/detach';
import type { EditorStore } from '../../core/store/EditorStore';
import type { ScreenRect, TextLineRect } from '../../engine';
import { measureElements } from '../thumbnails/useThumbnails';

/**
 * 拆成自由元素：先量出各个元素定格时在画面上的位置（画面比例 → 舞台坐标），再按位置换成自由元素。
 * 一步完成、可以撤销。不是智能页面（已经是空白页）时什么也不做。
 */
export async function detachSmartPage(store: EditorStore, slideId: string): Promise<DetachResult | null> {
  const { doc } = store.getState();
  const slide = findSlide(doc, slideId);
  if (!slide || slide.effect === 'blank') return null;
  const screen = await measureElements(doc, slide);
  const f = stageFrame(deckAspect(doc));
  // 画面比例（0～1，y 向下）→ 舞台坐标（中心原点，y 向上）
  const toStage = (r: ScreenRect): StageRect => ({ x: (r.x + r.w / 2 - 0.5) * f.w, y: (0.5 - (r.y + r.h / 2)) * f.h, w: r.w * f.w, h: r.h * f.h });
  const rects = new Map<string, StageRect>();
  for (const [ref, m] of screen) {
    if (objectIdOf(ref)) continue;
    const box = toStage(m.rect);
    const lines = m.lines.map((l: TextLineRect) => ({ ...toStage(l), size: l.size * f.h, rows: l.rows }));
    rects.set(ref, lines.length ? { ...box, lines } : box);
  }
  const result = detachSlide(slide, EffectCatalog.require(slide.effect), rects);
  store.dispatch(replaceSlide(result.slide, '拆成自由元素'));
  return result;
}
