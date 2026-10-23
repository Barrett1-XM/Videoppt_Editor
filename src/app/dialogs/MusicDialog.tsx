import { useEffect, useRef, useState } from 'react';
import type { MusicSpec } from '../../core/model/types';
import { setMusic } from '../../core/commands';
import { ASSET_PREFIX, BUILTIN_PREFIX, BUILTIN_TRACKS, DEFAULT_VOLUME, isAssetRef } from '../../core/music/catalog';
import { AssetStore } from '../../services/storage/assetStore';
import { MusicPlayer } from '../../services/audio/soundtrack';
import { useEditor, useEditorStore } from '../state/EditorContext';
import { Modal } from '../ui/Modal';
import { Icon } from '../ui/Icon';

/** 上传音乐的大小上限：素材会打包进工程文件，太大会让保存、打开都很慢 */
const MAX_UPLOAD_MB = 20;

/**
 * 背景音乐：不要音乐、四首内置配乐（可试听），或上传自己的音乐；调整音量。
 * 放映时播放，导出视频时混进音轨（循环铺满整份演示，结尾淡出）。
 */
export function MusicDialog({ onClose }: { onClose: () => void }) {
  const store = useEditorStore();
  const music = useEditor((s) => s.doc.music);
  const [playing, setPlaying] = useState<string | null>(null);
  const [uploadName, setUploadName] = useState<string | null>(null);
  const [error, setError] = useState('');
  const player = useRef<MusicPlayer>();
  const fileRef = useRef<HTMLInputElement>(null);
  const volume = music?.volume ?? DEFAULT_VOLUME;

  const stop = () => { player.current?.stop(); player.current = undefined; setPlaying(null); };
  useEffect(() => stop, []);

  // 当前用的是上传的音乐时，显示文件名
  useEffect(() => {
    if (!music || !isAssetRef(music.src)) { setUploadName(null); return; }
    AssetStore.get(music.src.slice(ASSET_PREFIX.length)).then((a) => setUploadName(a?.name ?? '（本机找不到这个文件）'), () => setUploadName(null));
  }, [music?.src]);

  const choose = (src: string | null) => {
    store.dispatch(setMusic(src ? { src, volume: music?.volume } : undefined));
    store.sealHistory();
  };

  const preview = (spec: MusicSpec) => {
    const wasPlaying = playing === spec.src;
    stop();
    if (wasPlaying) return;
    const p = new MusicPlayer();
    player.current = p;
    setPlaying(spec.src);
    p.play(spec).catch((e) => { setError(String(e.message || e)); setPlaying(null); });
  };

  const upload = async (file: File | undefined) => {
    if (!file) return;
    setError('');
    if (file.size > MAX_UPLOAD_MB * 1024 * 1024) { setError(`音乐文件不能超过 ${MAX_UPLOAD_MB} MB。`); return; }
    try {
      const id = await AssetStore.put(file, file.name);
      choose(ASSET_PREFIX + id);
    } catch (e) {
      setError(`保存音乐失败：${(e as Error).message || e}`);
    }
  };

  const row = (src: string | null, label: string, note: string) => (
    <li className={'music-row' + ((music?.src ?? null) === src ? ' on' : '')} key={src ?? 'none'}>
      <button className="music-pick" onClick={() => choose(src)}>
        <span className="music-icon"><Icon name="music" size={15} /></span><strong>{label}</strong><span className="hint">{note}</span>
      </button>
      {src && (
        <button className="icon-btn" onClick={() => preview({ src, volume })} aria-label={`试听${label}`} title="试听">
          <Icon name={playing === src ? 'stop' : 'play'} size={14} />
        </button>
      )}
    </li>
  );

  return (
    <Modal title="背景音乐" onClose={() => { stop(); onClose(); }}>
      <ul className="music-list">
        {row(null, '不要音乐', '')}
        {BUILTIN_TRACKS.map((t) => row(BUILTIN_PREFIX + t.id, t.label, t.mood))}
        {music && isAssetRef(music.src) && row(music.src, uploadName ?? '我的音乐', '已上传')}
      </ul>
      <button className="btn" onClick={() => fileRef.current?.click()}><Icon name="upload" />上传自己的音乐…</button>
      <input ref={fileRef} type="file" accept="audio/*" hidden onChange={(e) => { upload(e.target.files?.[0]); e.target.value = ''; }} />
      <p className="hint">支持 MP3、M4A、WAV 等，不超过 {MAX_UPLOAD_MB} MB。音乐只存在这台电脑上，保存工程文件时会一起打包。请确认你有这首音乐的使用权。</p>

      {music && (
        <label className="field inline" htmlFor="music-volume">
          <span className="label">音量</span>
          <input id="music-volume" type="range" min={0} max={1} step={0.05} value={volume}
            onChange={(e) => store.dispatch(setMusic({ ...music, volume: Number(e.target.value) }))} onPointerUp={store.sealHistory} />
          <span className="num">{Math.round(volume * 100)}%</span>
        </label>
      )}
      {error && <p className="warn small">{error}</p>}
      <p className="hint">放映时自动播放；导出视频时混进音轨，循环铺满整份演示，结尾淡出。</p>
    </Modal>
  );
}
