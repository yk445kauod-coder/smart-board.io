import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './src/app/App';
import 'katex/dist/katex.min.css';
import './src/app/styles.css';

/** Keeps old `#/login` links (legacy cloud panel, bookmarks, E2E fixtures)
 * working while the product uses clean paths such as `/app/studio`. */
function normalizeLegacyHash(): void {
  const hash = window.location.hash;
  if (!hash.startsWith('#/')) return;
  window.history.replaceState(null, '', hash.slice(1));
}
normalizeLegacyHash();
window.addEventListener('hashchange', normalizeLegacyHash);
window.addEventListener('popstate', normalizeLegacyHash);

const container = document.getElementById('root');
if (!container) throw new Error('#root not found');

createRoot(container).render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </React.StrictMode>,
);
