import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';

async function boot() {
  // Mock-режим подключается динамически и не попадает в production-бандл
  if (import.meta.env.VITE_MOCK === 'true') {
    const { installMock } = await import('./mock/server');
    installMock();
  }
  const { App } = await import('./App');
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}

boot();
