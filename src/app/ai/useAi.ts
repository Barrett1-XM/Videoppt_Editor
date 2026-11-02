import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { aiReady, AiOutputError, type AiSettings } from '../../core/ai';
import { AiRequestError, loadAiSettings, onAiSettings } from '../../services/ai';

/** 当前的 AI 设置，以及能不能用（设置改了自动刷新） */
export function useAiSettings(): { settings: AiSettings; ready: boolean } {
  const settings = useSyncExternalStore(onAiSettings, loadAiSettings);
  return { settings, ready: aiReady(settings) };
}

export type AiTaskStatus = 'idle' | 'running' | 'error';

/**
 * 一次 AI 请求的状态：进行中、出错（带中文说明）、可以取消。组件卸载时自动取消，
 * 不会在关掉对话框以后还往文档里写东西。
 */
export function useAiTask() {
  const [status, setStatus] = useState<AiTaskStatus>('idle');
  const [error, setError] = useState('');
  const ctrl = useRef<AbortController | null>(null);

  useEffect(() => () => ctrl.current?.abort(), []);

  const run = useCallback(async <T,>(fn: (signal: AbortSignal) => Promise<T>): Promise<T | undefined> => {
    ctrl.current?.abort();
    const c = new AbortController();
    ctrl.current = c;
    setStatus('running');
    setError('');
    try {
      const out = await fn(c.signal);
      if (c.signal.aborted) return undefined;
      setStatus('idle');
      return out;
    } catch (e) {
      if (c.signal.aborted) return undefined;
      setStatus('error');
      setError(describeError(e));
      return undefined;
    } finally {
      if (ctrl.current === c) ctrl.current = null;
    }
  }, []);

  const cancel = useCallback(() => {
    ctrl.current?.abort();
    ctrl.current = null;
    setStatus('idle');
  }, []);

  return { status, error, running: status === 'running', run, cancel };
}

function describeError(e: unknown): string {
  if (e instanceof AiRequestError || e instanceof AiOutputError) return e.message;
  return `出错了：${e instanceof Error ? e.message : String(e)}`;
}
