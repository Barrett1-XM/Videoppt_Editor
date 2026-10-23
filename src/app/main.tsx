import { createRoot } from 'react-dom/client';
import { App } from './App';
import { EditorProvider } from './state/EditorContext';
import { bootstrap } from './bootstrap';
import './styles/index.css';

const { store } = bootstrap();

createRoot(document.getElementById('root')!).render(
  <EditorProvider value={store}>
    <App />
  </EditorProvider>,
);
