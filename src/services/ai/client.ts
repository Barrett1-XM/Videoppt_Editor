import { chatEndpoint, findProvider, type AiMessage, type AiRequestOptions, type AiSettings } from '../../core/ai';
import { SseParser } from './sse';

/**
 * 调用 OpenAI 兼容的对话接口（流式）。每收到一段文字调用一次 onText（参数是到目前为止的全文），
 * 结束后返回全文。网络、账号、额度的错误都翻译成 AiRequestError（中文说明，告诉用户怎么办）。
 */

export class AiRequestError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message);
    this.name = 'AiRequestError';
  }
}

export interface ChatOptions extends AiRequestOptions {
  signal?: AbortSignal;
  onText?: (full: string) => void;
}

export async function chat(settings: AiSettings, messages: AiMessage[], o: ChatOptions = {}): Promise<string> {
  const body: Record<string, unknown> = { model: settings.model, messages, stream: true };
  if (o.temperature !== undefined) body.temperature = o.temperature;
  if (o.maxTokens) body.max_tokens = o.maxTokens;
  if (o.json && findProvider(settings.provider)?.jsonMode) body.response_format = { type: 'json_object' };

  let res: Response;
  try {
    res = await fetch(chatEndpoint(settings.baseUrl), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(settings.apiKey ? { Authorization: `Bearer ${settings.apiKey}` } : {}),
      },
      body: JSON.stringify(body),
      signal: o.signal,
    });
  } catch (e) {
    if (o.signal?.aborted) throw e;
    throw new AiRequestError('连不上 AI 服务：请检查网络和接口地址。如果地址没错，可能是这家服务商不允许从浏览器直接调用，可以换一家，或者填一个代理地址。');
  }
  if (!res.ok) throw new AiRequestError(await describeHttpError(res), res.status);
  if (!res.body) throw new AiRequestError('AI 服务没有返回内容，请重试');

  const parser = new SseParser();
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let full = '';
  let streamed = false;
  let plain = '';
  const take = (events: string[]) => {
    for (const ev of events) {
      if (ev === '[DONE]') continue;
      let json: unknown;
      try { json = JSON.parse(ev); } catch { continue; }
      const delta = deltaText(json);
      if (delta) {
        full += delta;
        streamed = true;
        o.onText?.(full);
      }
      const err = errorText(json);
      if (err) throw new AiRequestError(`AI 服务出错：${err}`);
    }
  };
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    const chunk = decoder.decode(value, { stream: true });
    plain += chunk;
    take(parser.push(chunk));
  }
  take(parser.flush());
  // 有的代理不支持流式，直接返回整个 JSON
  if (!streamed) {
    try {
      const json = JSON.parse(plain);
      full = messageText(json);
      const err = errorText(json);
      if (err) throw new AiRequestError(`AI 服务出错：${err}`);
    } catch (e) {
      if (e instanceof AiRequestError) throw e;
    }
    if (full) o.onText?.(full);
  }
  if (!full.trim()) throw new AiRequestError('AI 没有返回内容，请重试');
  return full;
}

type Json = Record<string, unknown>;
const rec = (v: unknown): v is Json => !!v && typeof v === 'object';

function deltaText(json: unknown): string {
  if (!rec(json) || !Array.isArray(json.choices)) return '';
  const c = json.choices[0];
  return rec(c) && rec(c.delta) && typeof c.delta.content === 'string' ? c.delta.content : '';
}

function messageText(json: unknown): string {
  if (!rec(json) || !Array.isArray(json.choices)) return '';
  const c = json.choices[0];
  return rec(c) && rec(c.message) && typeof c.message.content === 'string' ? c.message.content : '';
}

function errorText(json: unknown): string {
  if (!rec(json) || !json.error) return '';
  const e = json.error;
  return typeof e === 'string' ? e : rec(e) && typeof e.message === 'string' ? e.message : '未知错误';
}

async function describeHttpError(res: Response): Promise<string> {
  let detail = '';
  try { detail = errorText(await res.json()); } catch { /* 不是 JSON */ }
  const tail = detail ? `（服务商说明：${detail.slice(0, 160)}）` : '';
  switch (res.status) {
    case 401:
    case 403: return `密钥不对或没有权限，请在"AI 设置"里检查 API Key${tail}`;
    case 402: return `账户余额不足，请到服务商控制台充值${tail}`;
    case 404: return `找不到这个接口或模型，请检查接口地址和模型名${tail}`;
    case 429: return `请求太频繁或额度用完了，请稍后再试${tail}`;
    default: return res.status >= 500 ? `AI 服务暂时不可用（${res.status}），请稍后再试${tail}` : `请求失败（${res.status}）${tail}`;
  }
}
