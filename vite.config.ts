import { defineConfig, loadEnv } from 'vite';
import { gate } from './gate.ts';
import { scan } from './scan.ts';

const allowedHosts = ['reward.wevic.vn'];
export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [gate(loadEnv(mode, process.cwd(), 'SITE_').SITE_PASSWORD), scan()],
  server: { port: 5288, strictPort: true, allowedHosts, watch: { ignored: ['**/du-lieu/**'] } },
  preview: { port: 5289, strictPort: true, allowedHosts },
  build: { chunkSizeWarningLimit: 1200, rollupOptions: { input: ['index.html', 'camera.html'] } },
}));
