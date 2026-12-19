import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  plugins: [react()],
  cacheDir: '../.vite-cache',
  build: {
    rollupOptions: {
      input: {
        main: fileURLToPath(new URL('./index.html', import.meta.url)),
        'ssr-entry': fileURLToPath(new URL('./src/ssr-entry.js', import.meta.url))
      },
      output: { entryFileNames: chunk => chunk.name === 'ssr-entry' ? 'assets/ssr-entry.js' : 'assets/[name]-[hash].js' }
    }
  },
  server: {
    host: '127.0.0.1',
    port: 5173,
    proxy: { '/about-studio': 'http://127.0.0.1:8787', '/api': { target: 'http://127.0.0.1:8787', changeOrigin: true, ws: true } }
  }
});
