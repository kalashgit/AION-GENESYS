import { defineConfig } from '@playwright/test';
export default defineConfig({
 testDir:'./tests/browser',
 workers: 2,
 use:{baseURL:'http://127.0.0.1:5173',headless:true,channel:'chromium'},
 webServer:[
  {command:'npm run dev -- --port 5173 --strictPort',url:'http://127.0.0.1:5173',reuseExistingServer:!process.env.CI},
  {command:'npm run genesys',url:'http://127.0.0.1:8788/api/genesys/health',reuseExistingServer:!process.env.CI},
 ]
});
