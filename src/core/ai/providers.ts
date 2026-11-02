/**
 * AI 服务商：都用 OpenAI 兼容的对话接口（POST {baseUrl}/chat/completions，流式返回）。
 * 国内主流服务商都提供这种接口，所以一份调用代码就够了；没列出来的服务商、公司内部的代理、
 * 本机跑的模型，选"其他"填地址即可。
 *
 * 用户自己的密钥（API Key）只存在本机浏览器里，请求从浏览器直接发给服务商，不经过我们的服务器（我们也没有服务器）。
 * 模型名会随服务商更新，这里只是默认值，用户可以在设置里改成控制台里看到的名字。
 */

export interface AiProviderPreset {
  id: string;
  name: string;
  baseUrl: string;
  model: string;
  /** 申请密钥的页面 */
  keyUrl: string;
  /** 支持 response_format: json_object */
  jsonMode: boolean;
}

export const CUSTOM_PROVIDER = 'custom';

export const AI_PROVIDERS: readonly AiProviderPreset[] = [
  { id: 'deepseek', name: 'DeepSeek', baseUrl: 'https://api.deepseek.com', model: 'deepseek-flash', keyUrl: 'https://platform.deepseek.com/api_keys', jsonMode: true },
  { id: 'qwen', name: '通义千问（阿里云百炼）', baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1', model: 'qwen-plus', keyUrl: 'https://bailian.console.aliyun.com/', jsonMode: true },
  { id: 'kimi', name: 'Kimi（月之暗面）', baseUrl: 'https://api.moonshot.cn/v1', model: 'kimi-k3', keyUrl: 'https://platform.moonshot.cn/console/api-keys', jsonMode: true },
  { id: 'glm', name: '智谱 GLM', baseUrl: 'https://open.bigmodel.cn/api/paas/v4', model: 'glm-5.3', keyUrl: 'https://open.bigmodel.cn/usercenter/apikeys', jsonMode: true },
  { id: CUSTOM_PROVIDER, name: '其他（OpenAI 兼容接口）', baseUrl: '', model: '', keyUrl: '', jsonMode: false },
];

export const findProvider = (id: unknown) => AI_PROVIDERS.find((p) => p.id === id);

export interface AiSettings {
  provider: string;
  baseUrl: string;
  model: string;
  apiKey: string;
}

export const DEFAULT_AI_SETTINGS: AiSettings = { provider: 'deepseek', baseUrl: AI_PROVIDERS[0].baseUrl, model: AI_PROVIDERS[0].model, apiKey: '' };

const text = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

/** 规范化设置（从本机存储读出来的、用户填的）：不认识的服务商当"其他"，地址去掉结尾的斜杠 */
export function normalizeAiSettings(raw: unknown): AiSettings {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_AI_SETTINGS };
  const r = raw as Record<string, unknown>;
  const preset = findProvider(r.provider) ?? findProvider(CUSTOM_PROVIDER)!;
  return {
    provider: preset.id,
    baseUrl: (text(r.baseUrl, 300) || preset.baseUrl).replace(/\/+$/, ''),
    model: text(r.model, 100) || preset.model,
    apiKey: text(r.apiKey, 400),
  };
}

/** 设置完整到可以发请求了吗：地址是 http(s)、有模型名、有密钥（本机地址可以不要密钥） */
export function aiReady(s: AiSettings): boolean {
  if (!/^https?:\/\/\S+$/i.test(s.baseUrl) || !s.model) return false;
  return !!s.apiKey || isLocalUrl(s.baseUrl);
}

export const isLocalUrl = (url: string) => /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?(\/|$)/i.test(url);

/** 对话接口的完整地址：已经写到 /chat/completions 的不重复加 */
export function chatEndpoint(baseUrl: string): string {
  const base = baseUrl.replace(/\/+$/, '');
  return /\/chat\/completions$/.test(base) ? base : `${base}/chat/completions`;
}
