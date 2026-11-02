import { useState } from 'react';
import { AI_PROVIDERS, CUSTOM_PROVIDER, aiReady, findProvider, normalizeAiSettings, type AiSettings } from '../../core/ai';
import { AiService, saveAiSettings } from '../../services/ai';
import { Modal } from '../ui/Modal';
import { Icon } from '../ui/Icon';
import { useAiSettings, useAiTask } from './useAi';

/**
 * AI 设置：选服务商、填密钥（API Key），可以测试连接。密钥只存在这台电脑的浏览器里，
 * 请求直接从浏览器发给服务商；分享演示文件时不会带上密钥。
 */
export function AiSettingsDialog({ onClose }: { onClose: () => void }) {
  const { settings } = useAiSettings();
  const [draft, setDraft] = useState<AiSettings>(settings);
  const [tested, setTested] = useState(false);
  const task = useAiTask();
  const preset = findProvider(draft.provider) ?? findProvider(CUSTOM_PROVIDER)!;
  const custom = preset.id === CUSTOM_PROVIDER;
  const ready = aiReady(normalizeAiSettings(draft));

  const edit = (p: Partial<AiSettings>) => { setDraft({ ...draft, ...p }); setTested(false); };
  const pickProvider = (id: string) => {
    const p = findProvider(id)!;
    // 换服务商时地址和模型换成它的默认值；密钥不同服务商不通用，清空
    edit({ provider: id, baseUrl: p.baseUrl, model: p.model, apiKey: id === draft.provider ? draft.apiKey : '' });
  };
  const test = async () => {
    setTested(false);
    const ok = await task.run(async (signal) => { await AiService.test(normalizeAiSettings(draft), signal); return true; });
    setTested(!!ok);
  };
  const save = () => { saveAiSettings(draft); onClose(); };

  return (
    <Modal title="AI 设置" onClose={onClose}>
      <p className="hint lead">
        AI 功能用的是你自己在服务商那里申请的密钥（API Key），按用量付费，一份 10 页的演示通常只要几分钱。
        密钥只保存在这台电脑的浏览器里，请求直接发给服务商，不经过任何其他服务器。
      </p>

      <div className="field">
        <span>服务商</span>
        <div className="chip-grid two" role="radiogroup" aria-label="服务商">
          {AI_PROVIDERS.map((p) => (
            <button key={p.id} type="button" role="radio" aria-checked={p.id === preset.id}
              className={'chip' + (p.id === preset.id ? ' on' : '')} onClick={() => pickProvider(p.id)}>
              {p.name}
            </button>
          ))}
        </div>
      </div>

      <label className="field" htmlFor="ai-key">
        <span>API Key</span>
        <input id="ai-key" type="password" autoComplete="off" spellCheck={false} value={draft.apiKey}
          placeholder={custom ? '本机运行的模型可以不填' : 'sk-…'} onChange={(e) => edit({ apiKey: e.target.value })} />
      </label>
      {preset.keyUrl && (
        <p className="hint">还没有密钥？到 <a href={preset.keyUrl} target="_blank" rel="noreferrer">{preset.name} 控制台</a> 免费注册后创建一个。</p>
      )}

      <details className="ai-advanced" open={custom}>
        <summary>接口地址和模型</summary>
        <label className="field" htmlFor="ai-base">
          <span>接口地址（OpenAI 兼容）</span>
          <input id="ai-base" type="url" spellCheck={false} value={draft.baseUrl} placeholder="https://example.com/v1"
            onChange={(e) => edit({ baseUrl: e.target.value })} />
        </label>
        <label className="field" htmlFor="ai-model">
          <span>模型</span>
          <input id="ai-model" spellCheck={false} value={draft.model} placeholder="模型名，以服务商控制台为准"
            onChange={(e) => edit({ model: e.target.value })} />
        </label>
        <p className="hint">模型名会随服务商更新；如果提示"找不到模型"，到控制台复制最新的名字填在这里。</p>
      </details>

      {task.error && <p className="ai-error" role="alert">{task.error}</p>}
      {tested && <p className="ai-ok" role="status"><Icon name="check" size={14} />连接成功，可以用了</p>}

      <div className="modal-foot">
        <button className="btn ghost" disabled={!ready || task.running} onClick={test}>
          {task.running ? '正在测试…' : '测试连接'}
        </button>
        <span className="spacer" />
        <button className="btn ghost" onClick={onClose}>取消</button>
        <button className="btn primary" onClick={save}>保存</button>
      </div>
    </Modal>
  );
}
