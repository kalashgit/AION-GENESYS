// No provider connection or live DB. A single ephemeral SQLite fixture per Vite server.
import { readFileSync } from 'node:fs';
import { openDatabase } from './migrate.js';
import { ingestCandles } from './market.js';
import { ingestNews } from './news.js';
import { createApp } from './server.js';
import { loadConfig } from './config.js';
export function fixtureRadarPlugin() {
  function configure(vite) {
    if (!vite.httpServer) throw new Error('FIXTURE_REQUIRES_LOCAL_HTTP_SERVER');
    const db=openDatabase(':memory:');
    const fixtureCutoffMs=Date.parse('2026-01-03T00:00:00Z');
    const config={...loadConfig({}),fixtureMode:true,fixtureCutoffMs};
    const recordedAt=new Date(fixtureCutoffMs).toISOString();
    try {
      ingestCandles(db,JSON.parse(readFileSync(new URL('./tests/fixtures/coinbase.json',import.meta.url),'utf8')),{nowMs:fixtureCutoffMs,recordedAt});
      ingestNews(db,readFileSync(new URL('./tests/fixtures/fed.xml',import.meta.url),'utf8'),{nowMs:fixtureCutoffMs,recordedAt});
    } catch(error) {db.close();throw error;}
    const handler=createApp(db,config).listeners('request')[0];
    vite.middlewares.use((req,res,next)=>{
      if(req.url!=='/api/radar'&&req.url!=='/api/alerts/receipt')return next();
      return handler(req,res);
    });
    vite.httpServer.once('close',()=>db.close());
  }
  return {name:'oracle-fixture-radar',configureServer:configure,configurePreviewServer:configure};
}
