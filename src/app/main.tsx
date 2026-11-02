import { createRoot } from 'react-dom/client';
import { App } from './App';
import { EditorProvider } from './state/EditorContext';
import { bootstrap } from './bootstrap';
import { loadShow } from './show/loadShow';
import { ShowApp } from './show/ShowApp';
import { setAssetResolver } from '../engine';
import { AssetStore } from '../services/storage/assetStore';
import './styles/index.css';

// 引擎加载 3D 模型这类大文件时，从本机素材库（离线放映文件里是内存里的素材）取
setAssetResolver(async (id) => (await AssetStore.get(id))?.blob);

const root = createRoot(document.getElementById('root')!);

// 离线放映文件：直接进放映界面；否则是编辑器
const show = loadShow();
if (show) {
  root.render(<ShowApp doc={show} />);
} else {
  const { store } = bootstrap();
  root.render(
    <EditorProvider value={store}>
      <App />
    </EditorProvider>,
  );
}
