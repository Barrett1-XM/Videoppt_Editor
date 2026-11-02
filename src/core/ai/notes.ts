import { EffectCatalog } from '../effects/catalog';
import { isListField } from '../effects/types';
import type { Presentation, Slide, SlideObject } from '../model/types';
import { NOTES_MAX } from '../model/notes';
import { plainText } from '../richtext/rich';
import { cleanRewrite } from './rewrite';
import type { AiPrompt } from './types';

/**
 * 写讲稿：按这一页画面上的内容（页面字段和自己插入的文字、表格、图表、图示），
 * 结合前后页，写一段演讲者照着说的口语稿。
 */

export const NOTES_SECONDS_DEFAULT = 40;

/** 一页上的文字，按"标签：内容"一行一条，给模型看 */
export function slideText(slide: Slide): string {
  const meta = EffectCatalog.get(slide.effect);
  const lines: string[] = [];
  for (const f of meta?.fields ?? []) {
    const v = slide.props[f.key];
    if (isListField(f)) {
      if (!Array.isArray(v)) continue;
      v.forEach((item, i) => {
        const parts = f.fields.map((x) => item[x.key]).filter((x) => typeof x === 'string' ? x.trim() : typeof x === 'number');
        if (parts.length) lines.push(`${f.itemLabel} ${i + 1}：${parts.join(' · ')}`);
      });
    } else if ((f.kind === 'text' || f.kind === 'textarea' || f.kind === 'number') && v !== '' && v !== undefined) {
      lines.push(`${f.label}：${String(v).replace(/\n/g, ' ')}`);
    }
  }
  for (const o of slide.objects ?? []) {
    const t = objectText(o);
    if (t) lines.push(t);
  }
  return lines.join('\n');
}

function objectText(o: SlideObject): string {
  switch (o.kind) {
    case 'text': return plainText(o.text).trim();
    case 'shape': return o.text ? plainText(o.text).trim() : '';
    case 'table': return '表格：' + o.cells.map((r) => r.map((c) => plainText(c.text).trim()).join(' | ')).join('；');
    case 'chart': {
      const series = o.data.series.map((s) => `${s.name} ${s.values.map((v) => v ?? '-').join('/')}`).join('；');
      return `图表${o.options?.title ? `「${o.options.title}」` : ''}：${o.data.categories.join('/')}；${series}${o.options?.unit ? `（单位 ${o.options.unit}）` : ''}`;
    }
    case 'diagram': return '图示：' + o.items.map((it) => it.detail ? `${it.text}（${it.detail}）` : it.text).join(' → ');
    default: return '';
  }
}

export function notesPrompt(doc: Presentation, index: number, seconds = NOTES_SECONDS_DEFAULT): AiPrompt {
  const slide = doc.slides[index];
  const page = (i: number) => {
    const s = doc.slides[i];
    return s ? `第 ${i + 1} 页（${EffectCatalog.get(s.effect)?.name ?? s.effect}）\n${slideText(s) || '（没有文字）'}` : '';
  };
  const chars = Math.round(seconds * 4);
  const system = [
    '你是演讲教练，帮演讲者写这一页的讲稿。',
    `要求：口语化、第一人称，讲约 ${seconds} 秒（约 ${chars} 字）；先说这一页的结论，再展开；不要逐字念画面上的字，要补充画面上没有的解释、例子或过渡；`,
    '开头自然地接上一页，结尾为下一页做个铺垫；不要编造具体数据，需要数据时用"（这里换成真实数据）"标出。',
    '只输出讲稿本身，不要标题、不要引号、不要解释。',
  ].join('\n');
  const user = [
    `演示：${doc.title}`,
    index > 0 ? `上一页：${page(index - 1)}` : '这是第一页。',
    `【要写讲稿的这一页】${page(index)}`,
    index < doc.slides.length - 1 ? `下一页：${page(index + 1)}` : '这是最后一页。',
    slide.notes?.trim() ? `演讲者自己写的要点（以它为准）：${slide.notes.trim()}` : '',
  ].filter(Boolean).join('\n\n');
  return {
    messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
    options: { temperature: 0.7, maxTokens: 1500 },
  };
}

export function cleanNotes(output: string): string {
  return cleanRewrite(output).slice(0, NOTES_MAX);
}
