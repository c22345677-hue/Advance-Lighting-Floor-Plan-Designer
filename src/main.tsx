import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import { ConfirmHost } from './app/confirm';
import { ErrorBoundary } from './app/ErrorBoundary';
// Fonts ship with the app (Latin only), so visitors' browsers never contact a font service
// and the app looks the same offline.
import '@fontsource/barlow/latin-400.css';
import '@fontsource/barlow/latin-500.css';
import '@fontsource/barlow/latin-600.css';
import '@fontsource/barlow-semi-condensed/latin-500.css';
import '@fontsource/barlow-semi-condensed/latin-600.css';
import '@fontsource/ibm-plex-mono/latin-400.css';
import '@fontsource/ibm-plex-mono/latin-500.css';
import './app/styles.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <ConfirmHost>
        <App />
      </ConfirmHost>
    </ErrorBoundary>
  </StrictMode>,
);

// Offline support for the installed app (not in dev, and not in the single-file test build,
// which runs inside a sandboxed frame).
if (import.meta.env.PROD && !__SINGLE_FILE__ && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}
