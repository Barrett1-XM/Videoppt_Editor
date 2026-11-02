/**
 * AI 层的公共类型。AI 层分三段，各管一件事：
 * - core/ai（这里）：纯函数。写给模型的提示词、把模型的回答解析并校验成文档能用的数据。不联网、可测试。
 * - services/ai：联网。调用服务商的接口（OpenAI 兼容的对话接口，流式），把网络和账号错误翻译成人话。
 * - app/ai：界面。设置、生成整套演示、改写文字、数字变图表、写讲稿。
 * 模型的回答一律当作"不可信的外部输入"：经过和打开文件一样的规范化（normalizeProps 等）才进文档。
 */

export type AiRole = 'system' | 'user' | 'assistant';

export interface AiMessage {
  role: AiRole;
  content: string;
}

/** 一次请求的偏好：temperature 越低越稳定；json 为真时要求服务商按 JSON 回答（支持的服务商才会生效） */
export interface AiRequestOptions {
  temperature?: number;
  json?: boolean;
  /** 回答最长多少个 token（不给 = 服务商默认） */
  maxTokens?: number;
}

/** 一个 AI 任务：发给模型的消息和请求偏好。各功能的提示词函数都返回它 */
export interface AiPrompt {
  messages: AiMessage[];
  options: AiRequestOptions;
}

/** 模型的回答没法用（不是 JSON、缺内容……）。message 是给用户看的中文 */
export class AiOutputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AiOutputError';
  }
}
