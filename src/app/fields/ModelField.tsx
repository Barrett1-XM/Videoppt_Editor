import { useEffect, useState } from 'react';
import { ASSET_PREFIX, isAssetRef } from '../../core/music/catalog';
import { AssetStore } from '../../services/storage/assetStore';
import { Icon } from '../ui/Icon';

/** 模型文件的大小上限：再大浏览器里加载、存工程文件都会很慢 */
const MAX_MODEL_MB = 50;

/** .glb 文件开头的 4 个字节是 "glTF" */
async function isGlb(file: File): Promise<boolean> {
  const head = new Uint8Array(await file.slice(0, 4).arrayBuffer());
  return String.fromCharCode(...head) === 'glTF';
}

/**
 * 3D 模型字段：上传 .glb，文件存进本机素材库，字段的值是 "asset:<id>"（和上传的音乐一样，
 * 保存工程文件、导出放映文件时一起打包）。显示文件名，可以换一个或移除（移除后显示示意产品）。
 */
export function ModelField({ id, value, onChange }: { id: string; value: string; onChange: (v: string) => void }) {
  const [name, setName] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    setName('');
    if (isAssetRef(value)) {
      AssetStore.get(value.slice(ASSET_PREFIX.length))
        .then((a) => { if (alive) setName(a?.name ?? '（这台电脑上找不到这个模型文件）'); })
        .catch(() => {});
    }
    return () => { alive = false; };
  }, [value]);

  const upload = async (file: File | undefined) => {
    if (!file) return;
    setError('');
    if (file.size > MAX_MODEL_MB * 1024 * 1024) { setError(`模型文件不能超过 ${MAX_MODEL_MB} MB。`); return; }
    if (!(await isGlb(file))) { setError('请选择 .glb 格式的模型（二进制 glTF）。.gltf、.obj、.fbx 可以先用 Blender 导出成 .glb。'); return; }
    try {
      onChange(ASSET_PREFIX + (await AssetStore.put(file, file.name)));
    } catch (e) {
      setError(`保存模型失败：${(e as Error).message || e}`);
    }
  };

  return (
    <div className="model-field">
      <div className={'model-file' + (value ? '' : ' empty')}>
        <Icon name="box" size={16} />
        <span>{value ? name || '读取中…' : '未上传，显示示意产品'}</span>
      </div>
      <div className="row">
        <span className="btn small file">
          {value ? '换一个模型' : '上传 .glb 模型'}
          <input id={id} type="file" accept=".glb,model/gltf-binary" onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            void upload(file);
          }} />
        </span>
        {value ? <button className="btn small ghost" onClick={() => onChange('')}>移除</button> : null}
      </div>
      {error && <p className="warn small">{error}</p>}
      <p className="hint">自动配好灯光和反射。模型里的贴图、颜色会保留；用了 Draco 压缩的模型暂不支持。</p>
    </div>
  );
}
