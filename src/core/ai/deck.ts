import { EffectCatalog } from '../effects/catalog';
import { createPresentation, createSlide } from '../model/factory';
import { normalizeNotes } from '../model/notes';
import type { Presentation, Slide, SlideProps } from '../model/types';
import { TemplateCatalog, presentationFromTemplate, type TemplateCategory, type TemplateDef } from '../templates';
import { aiPages, aiVariants, describePages, describeTemplates } from './catalog';
import { extractJson, isRecord, str } from './json';
import { AiOutputError, type AiPrompt } from './types';

/**
 * 一句话生成整套演示：用户说"做什么"，模型挑一套模板、排好页面、写好每页文字和讲稿，
 * 返回一份 JSON 草稿；这里把草稿校验成真正的演示（和打开文件走同样的规范化）。
 */

export const DECK_PAGES_MIN = 4;
export const DECK_PAGES_MAX = 20;
export const DECK_PAGES_DEFAULT = 10;
export const BRIEF_MAX = 2000;

export interface DeckBrief {
  /** 一句话或一段话：讲什么、给谁讲、想达到什么效果 */
  topic: string;
  /** 大概几页 */
  pages: number;
  /** 场景（决定模板范围）；不给 = 让 AI 判断 */
  category?: TemplateCategory;
  /** 指定模板；不给 = 让 AI 在场景里挑 */
  templateId?: string;
  /** 每页都写讲稿 */
  notes: boolean;
}

/** 模型返回的草稿（解析和校验之后） */
export interface DeckDraft {
  title: string;
  templateId?: string;
  slides: DraftSlide[];
}

export interface DraftSlide {
  type: string;
  variant?: string;
  props: SlideProps;
  notes?: string;
}

const clampPages = (n: number) => Math.min(DECK_PAGES_MAX, Math.max(DECK_PAGES_MIN, Math.round(Number.isFinite(n) ? n : DECK_PAGES_DEFAULT)));

export function deckPrompt(brief: DeckBrief): AiPrompt {
  const pages = clampPages(brief.pages);
  const template = TemplateCatalog.get(brief.templateId);
  const scope = template
    ? `模板已经选好：${template.id}（${template.name}），templateId 填它。`
    : brief.category
      ? `场景是"${categoryLabel(brief.category)}"，从这个场景的模板里挑最合适的一套。`
      : '根据主题判断场景，挑最合适的一套模板。';

  const system = [
    '你是一位资深的发布会和路演演示策划，同时是文案高手。你要为用户策划一份用来上台放映的演示，并写好每一页的文字。',
    '',
    '写作要求：',
    '- 一页只讲一件事。标题像发布会大屏上的一句话：短、有力、有画面感，不要写成说明文。',
    '- 能用数字就用数字（"续航 48 小时"比"续航很长"好），但不要编造具体的公司、人名、奖项和统计数据；不确定的数字用合理的示例值，并在讲稿里提醒"请换成真实数据"。',
    '- 结构有起伏：开场抓人 → 问题或机会 → 方案或产品 → 证据（数据、对比、案例） → 收尾行动。',
    '- 页面类型要多样，同一种页面不要连着用；同一种页面多次出现时换不同的版式。',
    '- 文字长度要放得进画面：标题 4～16 个字，小标题 2～8 个字，描述 12～30 个字。',
    '- 讲稿是演讲者照着说的口语，每页 60～150 字，第一人称，不要重复画面上的字。',
    '',
    '可以用的页面（type）、版式（variant）和字段：',
    describePages(),
    '',
    '可以选的模板（templateId）：',
    describeTemplates(),
    '',
    '只输出一个 JSON 对象，不要任何解释，格式：',
    '{"title":"演示标题","templateId":"模板 id","slides":[{"type":"页面类型","variant":"版式 id","props":{字段: 值},"notes":"讲稿"}]}',
    '列表字段的值是对象数组，例如 "items":[{"head":"…","desc":"…"}]。数字字段写数字，不要带引号和单位。',
  ].join('\n');

  const user = [
    `主题：${Array.from(brief.topic.trim()).slice(0, BRIEF_MAX).join('')}`,
    `页数：${pages} 页左右（第一页是开场，最后一页是收尾）。`,
    scope,
    brief.notes ? '每一页都写讲稿（notes）。' : '不用写讲稿，notes 留空。',
  ].join('\n');

  return {
    messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
    options: { temperature: 0.7, json: true, maxTokens: 8000 },
  };
}

function categoryLabel(c: TemplateCategory): string {
  return ({ pitch: '融资路演', launch: '产品发布会', review: '年终汇报', event: '活动年会', brand: '品牌宣传', course: '分享培训', defense: '比赛答辩' } as const)[c];
}

/** 解析模型的回答：结构不对的页面跳过（不让一页坏掉整份），一页都不剩时报错 */
export function parseDeckDraft(text: string): DeckDraft {
  const raw = extractJson(text);
  const obj = isRecord(raw) ? raw : { slides: raw };
  const list = Array.isArray(obj.slides) ? obj.slides : [];
  const allowed = new Set(aiPages().map((m) => m.type));
  const slides: DraftSlide[] = [];
  for (const s of list.slice(0, DECK_PAGES_MAX + 4)) {
    if (!isRecord(s)) continue;
    const type = str(s.type ?? s.effect, 40);
    if (!allowed.has(type)) continue;
    const meta = EffectCatalog.require(type);
    const variant = str(s.variant, 40);
    const props = isRecord(s.props) ? (s.props as SlideProps) : {};
    slides.push({
      type,
      variant: aiVariants(meta).includes(variant) ? variant : undefined,
      props: withoutMedia(type, props),
      notes: normalizeNotes(s.notes),
    });
  }
  if (!slides.length) throw new AiOutputError('AI 没有给出能用的页面，请换个说法再试一次');
  return { title: str(obj.title, 60), templateId: str(obj.templateId, 60) || undefined, slides };
}

/** 图片、模型字段只能由用户上传：AI 写进去的网址一律丢掉 */
function withoutMedia(type: string, props: SlideProps): SlideProps {
  const meta = EffectCatalog.require(type);
  const out: SlideProps = { ...props };
  for (const f of meta.fields) if (f.kind === 'image' || f.kind === 'model') delete out[f.key];
  return out;
}

/**
 * 选用哪套模板：用户指定的 > 模型挑的（要在用户选的场景里） > 场景里的第一套 > 第一套发布会模板。
 */
export function pickTemplate(draft: Pick<DeckDraft, 'templateId'>, brief: Pick<DeckBrief, 'templateId' | 'category'>): TemplateDef | undefined {
  const all = TemplateCatalog.list();
  const chosen = TemplateCatalog.get(brief.templateId);
  if (chosen) return chosen;
  const suggested = TemplateCatalog.get(draft.templateId);
  if (suggested && (!brief.category || suggested.category === brief.category)) return suggested;
  return all.find((t) => t.category === (brief.category ?? 'launch')) ?? all[0];
}

/**
 * 草稿 → 演示：用模板的主题、配乐、页脚和动效风格，页面换成草稿里的。
 * 页面内容走 createSlide（normalizeProps），列表条数、数字范围、下拉选项都按页面定义修正。
 */
export function presentationFromDraft(draft: DeckDraft, brief: Pick<DeckBrief, 'templateId' | 'category'>, fallbackAccent: string): Presentation {
  const slides: Slide[] = draft.slides.map((d) => {
    const slide = createSlide(d.type, d.props, { variant: d.variant });
    if (d.notes) slide.notes = d.notes;
    return slide;
  });
  const template = pickTemplate(draft, brief);
  const base = template ? presentationFromTemplate(template) : createPresentation({ theme: { accent: fallbackAccent } });
  const first = slides[0]?.props.title;
  return { ...base, title: draft.title || (typeof first === 'string' && first) || base.title, slides };
}

/** 流式生成时的进度：目前写到第几页了（数 "type" 出现的次数，不需要完整的 JSON） */
export function draftProgress(partial: string): number {
  return (partial.match(/"(?:type|effect)"\s*:/g) ?? []).length;
}
