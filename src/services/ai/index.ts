import {
  chartPrompt, cleanNotes, cleanRewrite, deckPrompt, draftProgress, notesPrompt, parseChartDraft, parseDeckDraft, presentationFromDraft, rewritePrompt,
  type AiPrompt, type AiSettings, type ChartDraft, type DeckBrief, type RewriteAction, type RewriteContext,
} from '../../core/ai';
import type { Presentation } from '../../core/model/types';
import { chat } from './client';
import { loadAiSettings } from './settings';

export { AiRequestError } from './client';
export { loadAiSettings, saveAiSettings, onAiSettings } from './settings';

/**
 * AI 功能的入口：每个功能 = core/ai 的提示词 → 调用接口 → core/ai 的解析和校验。
 * 界面只调用这里，不直接拼提示词、不直接发请求。所有函数都可以用 signal 取消。
 */

interface RunOptions {
  signal?: AbortSignal;
  /** 换一套设置（"测试连接"时用还没保存的设置） */
  settings?: AiSettings;
}

const run = (prompt: AiPrompt, o: RunOptions & { onText?: (full: string) => void }) =>
  chat(o.settings ?? loadAiSettings(), prompt.messages, { ...prompt.options, signal: o.signal, onText: o.onText });

export const AiService = {
  /** 一句话生成整套演示。onProgress 报告已经写到第几页 */
  async generateDeck(brief: DeckBrief, accent: string, o: RunOptions & { onProgress?: (pages: number) => void } = {}): Promise<Presentation> {
    const text = await run(deckPrompt(brief), { ...o, onText: (full) => o.onProgress?.(draftProgress(full)) });
    return presentationFromDraft(parseDeckDraft(text), brief, accent);
  },

  /** 改写一段文字，返回改写后的文字（还没写进文档） */
  async rewrite(text: string, action: RewriteAction, ctx: RewriteContext, o: RunOptions & { onText?: (partial: string) => void } = {}): Promise<string> {
    const out = await run(rewritePrompt(text, action, ctx), { ...o, onText: (full) => o.onText?.(cleanRewrite(full)) });
    return cleanRewrite(out);
  },

  /** 从一段文字里整理出图表数据 */
  async chartFromText(text: string, o: RunOptions = {}): Promise<ChartDraft> {
    return parseChartDraft(await run(chartPrompt(text), o));
  },

  /** 给第 index 页写讲稿 */
  async writeNotes(doc: Presentation, index: number, o: RunOptions & { seconds?: number; onText?: (partial: string) => void } = {}): Promise<string> {
    const out = await run(notesPrompt(doc, index, o.seconds), { ...o, onText: (full) => o.onText?.(cleanNotes(full)) });
    return cleanNotes(out);
  },

  /** 测试连接：发一句最短的话，能收到回答就算通 */
  async test(settings: AiSettings, signal?: AbortSignal): Promise<void> {
    await chat(settings, [{ role: 'user', content: '只回答"好"这一个字。' }], { maxTokens: 8, signal });
  },
};
