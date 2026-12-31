import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './src/app/styles.css';
// Board canvas styles, bundled (no CDN). Must come before the shell so shell rules win.
import 'reactflow/dist/style.css';
import './components/shell/shell.css';

const container = document.getElementById('root');
if (!container) throw new Error('#root not found');

createRoot(container).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
