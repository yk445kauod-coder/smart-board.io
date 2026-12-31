import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './src/app/styles.css';
// Board canvas styles, bundled (no CDN). Must come before the shell so shell rules win.
import 'reactflow/dist/style.css';
// One font registry: every @font-face (shell and board families) lives in this file.
import './src/board/boardFonts.css';
import './components/shell/shell.css';
// Minimal chrome: top bar, command palette, toasts, start card. Must come last.
import './components/shell/chrome.css';

const container = document.getElementById('root');
if (!container) throw new Error('#root not found');

createRoot(container).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
