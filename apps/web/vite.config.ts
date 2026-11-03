import { defineConfig } from 'vite';

const API_TARGET = process.env.MANITYPE_API_URL ?? 'http://127.0.0.1:3000';

export default defineConfig({
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': { target: API_TARGET, changeOrigin: false },
      '/ws': { target: API_TARGET.replace(/^http/, 'ws'), ws: true, changeOrigin: false },
    },
  },
  preview: { port: 4173 },
  build: {
    target: 'es2022',
    sourcemap: true,
    cssCodeSplit: true,
  },
});
