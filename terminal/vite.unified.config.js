import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  root: fileURLToPath(new URL('./', import.meta.url)),
  envDir: false,
  envPrefix: [],
  build: {
    outDir: 'dist/genesis',
    rollupOptions: { input: fileURLToPath(new URL('./radar.html', import.meta.url)) },
  },
});
