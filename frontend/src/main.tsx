import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
// The Inter font is bundled with the app (no request to a font service).
import '@fontsource-variable/inter';
import App from '@/App';
import '@/index.css';

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('index.html has no element with id "root"');
}

createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
