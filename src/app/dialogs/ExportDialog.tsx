import { useRef, useState } from 'react';
import type { Presentation } from '../../core/model/types';
import { totalDuration, withoutHidden } from '../../core/model/queries';
import { deckAspect, framePixels } from '../../core/layout/aspect';
import { exportVideo, isVideoExportSupported } from '../../services/export/VideoExporter';
import { exportPdf, type PdfLayout } from '../../services/export/PdfExporter';
import { exportPptx, type PptxMode } from '../../services/export/pptx/PptxExporter';
import { exportShowFile, isShowFileSupported } from '../../services/export/showFile';
import { saveFile } from '../../services/platform/saveFile';
import { Modal } from '../ui/Modal';
import { Icon } from '../ui/Icon';

/**
 * 导出：PDF、PowerPoint、离线放映文件、视频。全部在浏览器里完成，不上传任何内容。
 * 每种格式自己的选项在下面；进度、取消、结果（预览 / 下载）共用。
 */
type Format = 'video' | 'pdf' | 'pptx' | 'show';

const FORMATS: { id: Format; label: string; note: string }[] = [
  { id: 'pdf', label: 'PDF', note: '发给评委、打印、在任何电脑上翻看' },
  { id: 'pptx', label: 'PowerPoint', note: '在 PowerPoint、WPS 里继续修改' },
  { id: 'show', label: '放映文件', note: '一个网页文件，没网、不装软件也能放映' },
  { id: 'video', label: '视频', note: 'MP4，带动画和转场，发朋友圈、自动播放' },
];

/** 视频清晰度：相对 1080p 成片的倍数（画面比例不是 16:9 时按同样的清晰度换算尺寸） */
const VIDEO_SCALES = { '1080': 1, '720': 2 / 3 } as const;
type VideoSize = keyof typeof VIDEO_SCALES;

interface Result {
  blob: Blob;
  filename: string;
  /** 视频的预览地址 */
  url?: string;
  warnings: string[];
}

const sizeText = (bytes: number) => (bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

export function ExportDialog({ doc, onClose }: { doc: Presentation; onClose: () => void }) {
  const [format, setFormat] = useState<Format>('pdf');
  const [videoSize, setVideoSize] = useState<VideoSize>('1080');
  const [pdfLayout, setPdfLayout] = useState<PdfLayout>('slides');
  const [pptxMode, setPptxMode] = useState<PptxMode>('editable');
  const [embedFonts, setEmbedFonts] = useState(true);
  const [pdfHidden, setPdfHidden] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState('');
  const abort = useRef<AbortController>();
  const busy = progress !== null;
  const name = doc.title || '演示';
  const videoPx = (size: VideoSize) => {
    const { width, height } = framePixels(deckAspect(doc), VIDEO_SCALES[size]);
    return `${width}×${height}`;
  };
  const hasNotes = doc.slides.some((s) => s.notes?.trim());
  const shown = withoutHidden(doc);
  const hiddenCount = doc.slides.length - shown.slides.length;

  const supported = format === 'video' ? isVideoExportSupported() : format === 'show' ? isShowFileSupported() : true;

  const pick = (f: Format) => {
    if (busy) return;
    setFormat(f);
    setResult(null);
    setError('');
  };

  const run = async () => {
    setError(''); setResult(null); setProgress(0);
    abort.current = new AbortController();
    const common = { signal: abort.current.signal, onProgress: (d: number, t: number) => setProgress(t ? d / t : 0) };
    try {
      let r: Result;
      switch (format) {
        case 'video': {
          const v = await exportVideo(doc, { ...framePixels(deckAspect(doc), VIDEO_SCALES[videoSize]), fps: 30, ...common });
          r = { blob: v.blob, filename: `${name}.${v.extension}`, url: URL.createObjectURL(v.blob), warnings: v.warnings };
          if (v.extension === 'webm') r.warnings.push('这个浏览器没有 H.264 编码器，已导出为 WebM。用 Chrome 或 Edge 可以导出 MP4。');
          break;
        }
        case 'pdf':
          r = { blob: await exportPdf(doc, { layout: pdfLayout, hidden: pdfHidden, ...common }), filename: `${name}${pdfLayout === 'notes' ? '（备注页）' : ''}.pdf`, warnings: [] };
          break;
        case 'pptx':
          r = { blob: await exportPptx(doc, { mode: pptxMode, ...common }), filename: `${name}.pptx`, warnings: [] };
          break;
        case 'show':
          r = { blob: await exportShowFile(doc, { embedFonts, ...common }), filename: `${name}（放映）.html`, warnings: [] };
          break;
      }
      setResult(r);
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setError(String((e as Error).message || e));
    } finally {
      setProgress(null);
    }
  };
  const close = () => { abort.current?.abort(); onClose(); };
  const download = () => result && saveFile(result.filename, result.blob).catch((e) => setError(String(e.message || e)));

  return (
    <Modal title="导出" onClose={close}>
      <div className="export-formats" role="radiogroup" aria-label="导出格式">
        {FORMATS.map((f) => (
          <button key={f.id} type="button" role="radio" aria-checked={format === f.id} className={'option-card' + (format === f.id ? ' on' : '')}
            disabled={busy} onClick={() => pick(f.id)}>
            <strong>{f.label}</strong>
            <span className="hint">{f.note}</span>
          </button>
        ))}
      </div>

      {format === 'video' && (
        <>
          {!isVideoExportSupported() && <p className="warn">当前浏览器不支持视频编码（WebCodecs），请用新版 Chrome 或 Edge 打开再导出。</p>}
          <p className="hint">
            共 {shown.slides.length} 页、{Math.round(totalDuration(shown))} 秒，30 帧/秒。{hiddenCount > 0 && `隐藏的 ${hiddenCount} 页不导出。`}
          </p>
          <Choice<VideoSize> label="清晰度" value={videoSize} disabled={busy} onChange={setVideoSize} options={[
            { id: '1080', label: '1080p 高清', note: `${videoPx('1080')}，适合投屏和发布` },
            { id: '720', label: '720p', note: `${videoPx('720')}，导出更快` },
          ]} />
        </>
      )}

      {format === 'pdf' && (
        <>
          <Choice<PdfLayout> label="版式" value={pdfLayout} disabled={busy} onChange={setPdfLayout} options={[
            { id: 'slides', label: '一页一张', note: '16:9，和放映时停住的画面一样' },
            { id: 'notes', label: '备注页', note: 'A4 竖版，上面是幻灯片、下面是讲稿' },
          ]} />
          {pdfLayout === 'notes' && !hasNotes && <p className="hint note">这份演示还没有写备注，可以在画布下面的备注栏里写。</p>}
          {hiddenCount > 0 && (
            <label className="check">
              <input type="checkbox" checked={pdfHidden} disabled={busy} onChange={(e) => setPdfHidden(e.target.checked)} />
              隐藏的 {hiddenCount} 页也导出
            </label>
          )}
          <p className="hint">每一页是高清图片，字不能选中、搜索。</p>
        </>
      )}

      {format === 'pptx' && (
        <>
          <Choice<PptxMode> label="方式" value={pptxMode} disabled={busy} onChange={setPptxMode} options={[
            { id: 'editable', label: '可以继续修改', note: '插入的文字、形状、表格、图表、图示都能在 PowerPoint 里改' },
            { id: 'image', label: '整页图片', note: '每页和画面完全一样，适合只拿去放映' },
          ]} />
          <p className="hint">
            {pptxMode === 'editable'
              ? '页面类型自带的画面（标题、卡片、光效）会变成这一页的背景图，不能改字；想在 PowerPoint 里改的内容请用功能区插入的文字和元素。备注、页码一起导出，动画换成淡入淡出。'
              : '备注一起导出，动画换成淡入淡出。'}
            {hiddenCount > 0 && '隐藏的页在 PowerPoint 里也是隐藏的。'}
          </p>
        </>
      )}

      {format === 'show' && (
        <>
          {!isShowFileSupported() && <p className="warn">开发模式下不能导出放映文件，请用构建好的版本。</p>}
          <p className="hint">
            导出一个 .html 文件，用 Chrome、Edge 或 Safari 打开就能放映，转场、动画、背景音乐和演讲者视图都在。
            比赛现场、会议室的电脑没网、不能装软件时也能用。
          </p>
          <label className="check">
            <input type="checkbox" checked={embedFonts} disabled={busy} onChange={(e) => setEmbedFonts(e.target.checked)} />
            带上字体（文件大一些，没网时字体也和现在一样）
          </label>
        </>
      )}

      {busy && (
        <div className="progress"><div style={{ width: `${Math.round((progress ?? 0) * 100)}%` }} /><span>{Math.round((progress ?? 0) * 100)}%</span></div>
      )}
      {error && <p className="warn">导出失败：{error}</p>}
      {result && (
        <div className="export-done">
          {result.url && <video src={result.url} controls />}
          <button className="btn primary" onClick={download}>
            <Icon name="download" />下载 {result.filename.split('.').pop()!.toUpperCase()}（{sizeText(result.blob.size)}）
          </button>
          {result.warnings.map((w) => <p key={w} className="warn small">{w}</p>)}
        </div>
      )}
      <p className="hint">全部在你的浏览器里完成，不上传任何内容。</p>
      <div className="modal-foot">
        {busy ? (
          <button className="btn ghost" onClick={() => abort.current?.abort()}>取消导出</button>
        ) : (
          <button className="btn primary" disabled={!supported} onClick={run}>{result ? '重新导出' : '开始导出'}</button>
        )}
      </div>
    </Modal>
  );
}

function Choice<T extends string>({ label, value, options, disabled, onChange }: {
  label: string; value: T; options: { id: T; label: string; note: string }[]; disabled: boolean; onChange: (v: T) => void;
}) {
  return (
    <div className="option-cards" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button key={o.id} type="button" role="radio" aria-checked={value === o.id} className={'option-card' + (value === o.id ? ' on' : '')}
          disabled={disabled} onClick={() => onChange(o.id)}>
          <strong>{o.label}</strong>
          <span className="hint">{o.note}</span>
        </button>
      ))}
    </div>
  );
}
