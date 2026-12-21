import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { FlashProvider } from './components/ui';
import { PrintPreviewPage } from './features/print/PrintPreviewPage';
import { DetailWindowApp } from './features/windows/DetailWindowApp';
import { isDetailWindow } from './features/windows/detailEvents';
import './locales/i18n';
import './styles/index.css';

const params = new URLSearchParams(window.location.search);
const isPrintMode =
  typeof window !== 'undefined' &&
  (params.get('print') === 'decompte' ||
    window.location.hash === '#print' ||
    window.location.hash === '#/print');

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {isPrintMode ? (
      <FlashProvider>
        <PrintPreviewPage />
      </FlashProvider>
    ) : isDetailWindow() ? (
      <DetailWindowApp />
    ) : (
      <App />
    )}
  </StrictMode>,
);
