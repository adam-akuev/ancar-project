import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { javaRunnerDev } from './scripts/vite-java-runner';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  return {
    // javaRunnerDev — запуск Java-решений через локальный JDK в mock-режиме (бэкенд делает то же в course-service)
    plugins: [react(), tailwindcss(), javaRunnerDev(fileURLToPath(new URL('.', import.meta.url)))],
    server: {
      port: 5173,
      // В dev-режиме все /api запросы уходят на бэкенд — CORS не нужен.
      // По умолчанию — nginx из docker-compose (порт 80): сам gateway (8080) наружу не опубликован.
      // Если запускаете gateway локально из IDE — задайте VITE_GATEWAY_URL=http://localhost:8080 в .env.local
      proxy: {
        '/api': { target: env.VITE_GATEWAY_URL || 'http://localhost', changeOrigin: true },
      },
    },
  };
});
