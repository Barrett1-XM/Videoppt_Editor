import { describe, expect, it } from 'vitest';
import { BUILTIN_TRACKS, normalizeMusic } from '../src/core/music/catalog';
import { TRACK_DEFS } from '../src/services/audio/builtinTracks';
import { setMusic } from '../src/core/commands';
import { EditorStore } from '../src/core/store/EditorStore';
import { samplePresentation } from '../src/core/io/samples';
import { assetRefs, parseProject, parseProjectBundle, serializeProject } from '../src/core/io/projectFile';

describe('背景音乐', () => {
  it('目录里的每首内置配乐都有合成实现，反之亦然', () => {
    expect(Object.keys(TRACK_DEFS).sort()).toEqual(BUILTIN_TRACKS.map((t) => t.id).sort());
  });

  it('规范化：只认内置配乐和素材引用，音量限制在 0～1，默认音量不存', () => {
    expect(normalizeMusic({ src: 'builtin:epic', volume: 3 })).toEqual({ src: 'builtin:epic', volume: 1 });
    expect(normalizeMusic({ src: 'builtin:epic', volume: 0.7 })).toEqual({ src: 'builtin:epic' });
    expect(normalizeMusic({ src: 'asset:abc123' })).toEqual({ src: 'asset:abc123' });
    expect(normalizeMusic({ src: 'https://example.com/a.mp3' })).toBeUndefined();
    expect(normalizeMusic({ src: 'builtin:nope' })).toBeUndefined();
  });

  it('设置音乐可撤销，拖动音量合并为一步', () => {
    const store = new EditorStore(samplePresentation());
    store.dispatch(setMusic({ src: 'builtin:pulse' }));
    store.sealHistory();
    store.dispatch(setMusic({ src: 'builtin:pulse', volume: 0.3 }));
    store.dispatch(setMusic({ src: 'builtin:pulse', volume: 0.4 }));
    expect(store.getState().doc.music).toEqual({ src: 'builtin:pulse', volume: 0.4 });
    store.undo();
    expect(store.getState().doc.music).toEqual({ src: 'builtin:pulse' });
    store.dispatch(setMusic(undefined));
    expect('music' in store.getState().doc).toBe(false);
  });

  it('工程文件带着上传的音乐一起保存、打开', () => {
    const doc = { ...samplePresentation(), music: { src: 'asset:song01' } };
    expect(assetRefs(doc)).toEqual(['song01']);
    expect(assetRefs(samplePresentation())).toEqual([]);
    const text = serializeProject(doc, { song01: { name: 'a.mp3', type: 'audio/mpeg', data: 'AAAA' } });
    const { doc: back, assets } = parseProjectBundle(text);
    expect(back.music).toEqual({ src: 'asset:song01' });
    expect(assets).toEqual({ song01: { name: 'a.mp3', type: 'audio/mpeg', data: 'AAAA' } });
    expect('assets' in parseProject(text)).toBe(false); // 素材不会混进文档本身
    expect(serializeProject(samplePresentation())).not.toContain('"assets"');
  });
});
