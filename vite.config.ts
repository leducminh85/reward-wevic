import { defineConfig, loadEnv } from 'vite';
import { gate } from './gate.ts';

const allowedHosts = ['reward.wevic.vn'];
export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [gate(loadEnv(mode, process.cwd(), 'SITE_').SITE_PASSWORD)],
  server: { port: 5288, strictPort: true, allowedHosts },
  preview: { port: 5289, strictPort: true, allowedHosts },
  build: { chunkSizeWarningLimit: 1200 },
}));
