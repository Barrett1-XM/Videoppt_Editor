import type { AiPrompt } from './types';

/**
 * 改写一段文字：精简、更有力、更正式、更口语、展开、译成英文。
 * 改写的结果先给用户看，用户点"替换"才写进文档（可撤销）。
 */

export type RewriteAction = 'shorten' | 'punchy' | 'formal' | 'spoken' | 'expand' | 'english';

export const REWRITE_ACTIONS: readonly { id: RewriteAction; label: string; instruction: string }[] = [
  { id: 'shorten', label: '精简', instruction: '删掉可有可无的字，压缩到原来的一半左右，意思不变。' },
  { id: 'punchy', label: '更有力', instruction: '改得更有冲击力，像发布会大屏上的一句话：短句、动词有力、有画面感，可以用对仗或数字。' },
  { id: 'formal', label: '更正式', instruction: '改成正式、专业的书面语，适合给投资人、评委或领导看。' },
  { id: 'spoken', label: '更口语', instruction: '改成自然的口语，像当面讲给人听，亲切但不随便。' },
  { id: 'expand', label: '展开一点', instruction: '在不编造事实的前提下补充细节或解释，长度增加一半左右。' },
  { id: 'english', label: '译成英文', instruction: '翻译成地道、简洁的英文，保留数字和专有名词。' },
];

export const REWRITE_MAX = 2000;

export interface RewriteContext {
  /** 演示标题，帮助模型理解语境 */
  deckTitle?: string;
  /** 这段文字在哪里，例如"要点页的小标题" */
  where?: string;
}

export function rewritePrompt(text: string, action: RewriteAction, ctx: RewriteContext = {}): AiPrompt {
  const a = REWRITE_ACTIONS.find((x) => x.id === action) ?? REWRITE_ACTIONS[0];
  const lines = [
    '你是演示文稿的文案编辑。按要求改写用户给的文字。',
    `要求：${a.instruction}`,
    '只输出改写后的文字本身：不要引号、不要解释、不要"改写后："这类前缀；原文分几行，结果也分几行。',
  ];
  const context = [ctx.deckTitle && `演示标题：${ctx.deckTitle}`, ctx.where && `位置：${ctx.where}`].filter(Boolean).join('；');
  return {
    messages: [
      { role: 'system', content: lines.join('\n') },
      { role: 'user', content: (context ? `（${context}）\n` : '') + Array.from(text).slice(0, REWRITE_MAX).join('') },
    ],
    options: { temperature: action === 'english' ? 0.3 : 0.7, maxTokens: 1200 },
  };
}

/** 清理模型的回答：去掉代码块、整句外面的引号、"改写后："之类的前缀和首尾空白 */
export function cleanRewrite(output: string): string {
  let s = output.trim();
  const fenced = s.match(/^```[a-z]*\s*([\s\S]*?)```$/i);
  if (fenced) s = fenced[1].trim();
  s = s.replace(/^(改写后|改写|结果|译文|英文|精简后|输出)\s*[:：]\s*/, '');
  const quoted = s.match(/^["“「『'](.*)["”」』']$/s);
  if (quoted) s = quoted[1].trim();
  return s;
}
