import { useRef, useState } from 'react';
import type { Presentation } from '../../core/model/types';
import { totalDuration } from '../../core/model/queries';
import { exportVideo, isVideoExportSupported } from '../../services/export/VideoExporter';
import { saveFile } from '../../services/platform/saveFile';
import { Modal } from '../ui/Modal';
import { Icon } from '../ui/Icon';

const PRESETS = { '1080': [1920, 1080], '720': [1280, 720] } as const;
const RES_OPTIONS: { id: keyof typeof PRESETS; label: string; note: string }[] = [
  { id: '1080', label: '1080p 高清', note: '1920×1080，适合投屏和发布' },
  { id: '720', label: '720p', note: '1280×720，导出更快' },
];

export function ExportDialog({ doc, onClose }: { doc: Presentation; onClose: () => void }) {
  const [res, setRes] = useState<keyof typeof PRESETS>('1080');
  const [progress, setProgress] = useState<number | null>(null);
  const [result, setResult] = useState<{ url: string; blob: Blob; ext: string; warnings: string[] } | null>(null);
  const [error, setError] = useState('');
  const abort = useRef<AbortController>();
  const supported = isVideoExportSupported();

  const run = async () => {
    setError(''); setResult(null); setProgress(0);
    abort.current = new AbortController();
    const [width, height] = PRESETS[res];
    try {
      const r = await exportVideo(doc, { width, height, fps: 30, signal: abort.current.signal, onProgress: (d, t) => setProgress(d / t) });
      setResult({ url: URL.createObjectURL(r.blob), blob: r.blob, ext: r.extension, warnings: r.warnings });
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setError(String((e as Error).message || e));
    } finally {
      setProgress(null);
    }
  };
  const close = () => { abort.current?.abort(); onClose(); };

  return (
    <Modal title="导出视频" onClose={close}>
      {!supported && <p className="warn">当前浏览器不支持视频编码（WebCodecs），请用新版 Chrome 或 Edge 打开再导出。</p>}
      <p className="hint">
        共 {doc.slides.length} 页、{Math.round(totalDuration(doc))} 秒，30 帧/秒。全部在你的浏览器里完成，不上传任何内容。
      </p>
      <div className="option-cards" role="radiogroup" aria-label="清晰度">
        {RES_OPTIONS.map((o) => (
          <button key={o.id} role="radio" aria-checked={res === o.id} className={'option-card' + (res === o.id ? ' on' : '')}
            disabled={progress !== null} onClick={() => setRes(o.id)}>
            <strong>{o.label}</strong>
            <span className="hint">{o.note}</span>
          </button>
        ))}
      </div>
      {progress !== null && (
        <div className="progress"><div style={{ width: `${Math.round(progress * 100)}%` }} /><span>{Math.round(progress * 100)}%</span></div>
      )}
      {error && <p className="warn">导出失败：{error}</p>}
      {result && (
        <div className="export-done">
          <video src={result.url} controls />
          <button className="btn primary" onClick={() => saveFile(`${doc.title || '演示'}.${result.ext}`, result.blob).catch((e) => setError(String(e.message || e)))}>
            <Icon name="download" />下载 {result.ext.toUpperCase()}
          </button>
          {result.warnings.map((w) => <p key={w} className="warn small">{w}</p>)}
          {result.ext === 'webm' && <p className="hint">这个浏览器没有 H.264 编码器，已导出为 WebM。用 Chrome 或 Edge 可以导出 MP4。</p>}
        </div>
      )}
      <div className="modal-foot">
        {progress !== null ? (
          <button className="btn ghost" onClick={() => abort.current?.abort()}>取消导出</button>
        ) : (
          <button className="btn primary" disabled={!supported} onClick={run}>{result ? '重新导出' : '开始导出'}</button>
        )}
      </div>
    </Modal>
  );
}
