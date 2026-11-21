import { defineConfig } from 'vite';
export default defineConfig({
 server: { proxy: { '/api/genesys': 'http://127.0.0.1:8788', '/api': 'http://127.0.0.1:8787' } },
 preview: { proxy: { '/api/genesys': 'http://127.0.0.1:8788' } },
 build: { rollupOptions: { input: { terminal: 'index.html', prototype: 'prototype.html' } } }
});
