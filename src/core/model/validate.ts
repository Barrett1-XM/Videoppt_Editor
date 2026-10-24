import { EffectCatalog } from '../effects/catalog';
import { elementKeys } from '../effects/types';
import { normalizeLayouts } from '../layout/layout';
import { normalizeMotions, normalizePace } from '../motion/motion';
import { normalizeCamera } from '../camera/camera';
import { normalizeTransition } from '../transitions/catalog';
import { normalizeMusic } from '../music/catalog';
import { TemplateCatalog } from '../templates/catalog';
import { normalizeFontId, normalizeLookId } from '../looks/catalog';
import type { Presentation, Slide, Theme } from './types';
import { SCHEMA_VERSION } from './types';
import { createId } from './ids';

/**
 * 校验并修复文档：外部来的数据（文件、本地存储、未来的云端）都不可信。
 * 能修的修（补默认值、夹紧时长、补 ID），修不了的抛错。
 */
export class ValidationError extends Error {}

const HEX = /^#[0-9a-f]{6}$/i;
const clampDuration = (d: unknown) => {
  const n = Number(d);
  return Number.isFinite(n) ? Math.min(60, Math.max(1, n)) : 6;
};

function normalizeTheme(raw: Partial<Theme> | undefined): Theme {
  const theme: Theme = { accent: HEX.test(raw?.accent ?? '') ? raw!.accent! : '#3d8bff' };
  const pace = normalizePace(raw?.pace);
  if (pace !== undefined) theme.pace = pace;
  const look = normalizeLookId(raw?.look);
  if (look) theme.look = look;
  const font = normalizeFontId(raw?.font);
  if (font) theme.font = font;
  return theme;
}

export function normalizePresentation(p: Presentation): Presentation {
  if (p.schemaVersion !== SCHEMA_VERSION) throw new ValidationError('文档版本不匹配');
  if (!Array.isArray(p.slides) || p.slides.length === 0) throw new ValidationError('文档里没有任何页面');
  const seen = new Set<string>();
  const slides: Slide[] = p.slides.map((s) => {
    const meta = EffectCatalog.get(s?.effect);
    if (!meta) throw new ValidationError(`不认识的效果：${String(s?.effect)}`);
    let id = typeof s.id === 'string' && s.id ? s.id : createId();
    if (seen.has(id)) id = createId();
    seen.add(id);
    const props: Slide['props'] = { ...meta.defaults };
    for (const [k, v] of Object.entries(s.props ?? {})) if (typeof v === 'string' || typeof v === 'number') props[k] = v;
    for (const f of meta.fields) {
      if (f.kind === 'select' && !f.options.some((o) => o.value === props[f.key])) props[f.key] = meta.defaults[f.key];
    }
    const slide: Slide = { id, effect: s.effect, duration: clampDuration(s.duration), props };
    const elements = normalizeLayouts(s.elements, elementKeys(meta));
    if (elements) slide.elements = elements;
    const motions = normalizeMotions(s.motions, elementKeys(meta));
    if (motions) slide.motions = motions;
    const camera = normalizeCamera(s.camera);
    if (camera) slide.camera = camera;
    const transition = normalizeTransition(s.transition);
    if (transition) slide.transition = transition;
    return slide;
  });
  const doc: Presentation = {
    schemaVersion: SCHEMA_VERSION,
    id: typeof p.id === 'string' && p.id ? p.id : createId(),
    title: typeof p.title === 'string' ? p.title : '未命名演示',
    theme: normalizeTheme(p.theme),
    slides,
  };
  // 不认识的模板（例如来自更新版本、或模板已下架）直接去掉，页面按效果自带风格显示
  if (TemplateCatalog.get(p.templateId)) doc.templateId = p.templateId;
  const music = normalizeMusic(p.music);
  if (music) doc.music = music;
  return doc;
}
