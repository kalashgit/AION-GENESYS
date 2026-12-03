import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  root: fileURLToPath(new URL('./', import.meta.url)),
  envDir: false,
  envPrefix: [],
  build: {
    outDir: 'dist/genesis',
    rollupOptions: { input: {
      radar: fileURLToPath(new URL('./radar.html', import.meta.url)),
      replay: fileURLToPath(new URL('./replay.html', import.meta.url)), // sweep 9: served only by the REPLAY process
    } },
  },
});
