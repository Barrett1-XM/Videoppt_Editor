import { EffectCatalog } from '../effects/catalog';
import { allElementKeys, resolveVariant } from '../effects/types';
import { normalizeProps } from '../effects/props';
import { normalizeLayouts } from '../layout/layout';
import { normalizeMotions, normalizePace } from '../motion/motion';
import { normalizeMotionLevel } from '../motion/intensity';
import { normalizeCamera } from '../camera/camera';
import { normalizeTransition } from '../transitions/catalog';
import { normalizeMusic } from '../music/catalog';
import { normalizeObjects } from '../objects/normalize';
import { routeConnectors } from '../objects/connector';
import { normalizeBackground } from '../background/background';
import { normalizeNotes } from './notes';
import { normalizeFooter } from '../footer/footer';
import { normalizeAspect } from '../layout/aspect';
import { normalizeGuides } from '../layout/guides';
import { normalizeSections } from '../sections/sections';
import { normalizeBuilds } from '../builds/normalize';
import { objectRef } from '../objects/items';
import { TemplateCatalog } from '../templates/catalog';
import { normalizeFontId, normalizeLookId } from '../looks/catalog';
import { normalizeBrand } from '../brand/brand';
import { MASTER_MAX_OBJECTS } from '../master/master';
import type { Presentation, Slide, SlideMaster, SlideObject, Theme } from './types';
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
  const motion = normalizeMotionLevel(raw?.motion);
  if (motion) theme.motion = motion;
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
    const props = normalizeProps(meta, s.props);
    const slide: Slide = { id, effect: s.effect, duration: clampDuration(s.duration), props };
    // 默认版式不写进文档，只留真正选过的
    if (typeof s.variant === 'string' && resolveVariant(meta, s.variant) === s.variant && s.variant !== meta.variants[0].id) slide.variant = s.variant;
    const look = normalizeLookId(s.look);
    if (look) slide.look = look;
    const keys = allElementKeys(meta);
    const elements = normalizeLayouts(s.elements, keys);
    if (elements) slide.elements = elements;
    const motions = normalizeMotions(s.motions, keys);
    if (motions) slide.motions = motions;
    const camera = normalizeCamera(s.camera);
    if (camera) slide.camera = camera;
    const transition = normalizeTransition(s.transition);
    if (transition) slide.transition = transition;
    const objects = normalizeObjects(s.objects);
    if (objects) slide.objects = routeConnectors(objects);
    const background = normalizeBackground(s.background);
    if (background) slide.background = background;
    const notes = normalizeNotes(s.notes);
    if (notes) slide.notes = notes;
    if (s.hideFooter === true) slide.hideFooter = true;
    if (s.hidden === true) slide.hidden = true;
    if (s.hideMaster === true) slide.hideMaster = true;
    // 点击动画只能指向这一页可能有的东西：效果的元素，或者这一页的自由元素
    const builds = normalizeBuilds(s.builds, new Set([...keys, ...(slide.objects ?? []).map((o) => objectRef(o.id))]));
    if (builds) slide.builds = builds;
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
  const footer = normalizeFooter(p.footer);
  if (footer) doc.footer = footer;
  const aspect = normalizeAspect(p.aspect);
  if (aspect) doc.aspect = aspect;
  const sections = normalizeSections(p.sections, slides);
  if (sections) doc.sections = sections;
  const guides = normalizeGuides(p.guides);
  if (guides) doc.guides = guides;
  const brand = normalizeBrand(p.brand);
  if (brand) doc.brand = brand;
  const master = normalizeMaster(p.master);
  if (master) doc.master = master;
  return doc;
}

/** 母版：元素和页面上的一样规范化，但没有入场动画；什么都没有时去掉 */
export function normalizeMaster(raw: unknown): SlideMaster | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const objects = normalizeObjects(r.objects)?.slice(0, MASTER_MAX_OBJECTS).map((o) => {
    if (!o.motion) return o;
    const { motion: _m, ...rest } = o;
    return rest as SlideObject;
  });
  const master: SlideMaster = {};
  if (objects?.length) master.objects = routeConnectors(objects);
  const background = normalizeBackground(r.background);
  if (background) master.background = background;
  return master.objects || master.background ? master : undefined;
}
