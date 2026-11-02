import { normalizeAiSettings, type AiSettings } from '../../core/ai';

/**
 * AI 设置存在本机浏览器（localStorage），不进演示文件：密钥是个人的，分享演示文件时不能带出去。
 * 浏览器禁止存储时（隐私模式）设置只在这次打开期间有效。
 */
const KEY = 'videoppt.ai';
let memory: AiSettings | null = null;
const listeners = new Set<(s: AiSettings) => void>();

export function loadAiSettings(): AiSettings {
  if (memory) return memory;
  try {
    const raw = localStorage.getItem(KEY);
    memory = normalizeAiSettings(raw ? JSON.parse(raw) : null);
  } catch {
    memory = normalizeAiSettings(null);
  }
  return memory;
}

export function saveAiSettings(next: AiSettings) {
  memory = normalizeAiSettings(next);
  try { localStorage.setItem(KEY, JSON.stringify(memory)); } catch { /* 存不了就只在内存里 */ }
  listeners.forEach((l) => l(memory!));
}

export function onAiSettings(fn: (s: AiSettings) => void) {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}
