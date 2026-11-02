import { AiOutputError } from './types';

/**
 * 从模型的回答里取出 JSON。模型常见的"不规矩"：包在 ```json 代码块里、前后带一句说明、
 * 结尾多一个逗号、用了中文引号做键。这些都能容忍；真的取不出来时抛 AiOutputError。
 */
export function extractJson(text: string): unknown {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const body = fenced ? fenced[1] : text;
  const start = body.search(/[[{]/);
  if (start < 0) throw new AiOutputError('AI 的回答里没有找到内容，请重试一次');
  const open = body[start];
  const close = open === '{' ? '}' : ']';
  const end = body.lastIndexOf(close);
  if (end <= start) throw new AiOutputError('AI 的回答不完整（可能太长被截断了），请减少页数后重试');
  const raw = body.slice(start, end + 1);
  for (const candidate of [raw, relax(raw)]) {
    try { return JSON.parse(candidate); } catch { /* 试下一种 */ }
  }
  throw new AiOutputError('AI 的回答格式不对，请重试一次');
}

/** 宽松修正：去掉对象和数组结尾多余的逗号，把中文引号换成英文引号 */
function relax(s: string): string {
  return s.replace(/[“”]/g, '"').replace(/,\s*([}\]])/g, '$1');
}

/** 取出字符串字段：不是字符串时返回空串，去掉首尾空白，最多 max 个字 */
export function str(v: unknown, max = 200): string {
  if (typeof v === 'number' && Number.isFinite(v)) return String(v);
  return typeof v === 'string' ? Array.from(v.trim()).slice(0, max).join('') : '';
}

export const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
