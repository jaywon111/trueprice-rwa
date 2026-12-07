import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './index.css';

const container = document.getElementById('root');
if (!container) throw new Error('Missing the TruePrice app mount point.');

createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>
);
