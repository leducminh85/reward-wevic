import { defineConfig } from 'vite';

const allowedHosts = ['reward.wevic.vn'];
export default defineConfig({
  base: './',
  server: { port: 5288, strictPort: true, allowedHosts },
  preview: { port: 5289, strictPort: true, allowedHosts },
  build: { chunkSizeWarningLimit: 1200 },
});
