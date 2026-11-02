import { createRoot } from 'react-dom/client';
import { App } from './App';
import { EditorProvider } from './state/EditorContext';
import { bootstrap } from './bootstrap';
import { loadShow } from './show/loadShow';
import { ShowApp } from './show/ShowApp';
import './styles/index.css';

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
