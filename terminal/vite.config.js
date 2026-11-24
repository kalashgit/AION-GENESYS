import { defineConfig } from 'vite';
import { localOnlyPlugin } from './local-access.js';
const proxy = {
 '^/api/genesys/(health|review)$': { target: 'http://127.0.0.1:8788', changeOrigin: true, xfwd: false },
};
export default defineConfig({
 envDir: false,
 envPrefix: [],
 plugins: [localOnlyPlugin()],
 server: { host: '127.0.0.1', port: 5173, strictPort: true, allowedHosts: ['localhost'], proxy },
 preview: { host: '127.0.0.1', port: 4173, strictPort: true, allowedHosts: ['localhost'], proxy },
 build: { rollupOptions: { input: { terminal: 'index.html', prototype: 'prototype.html', feat02: 'feat02.html' } } }
});
