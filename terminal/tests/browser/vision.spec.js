import {test,expect} from '@playwright/test';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../../../',import.meta.url));
// MOCK ONLY: these values are invented contract rows, not real research evidence.
const raw=execFileSync('python3',['-c',`
import json,tempfile,time
from pathlib import Path
from genesis_knowledge.tests.test_binance_vision import mock_fetch
from genesis_knowledge.market_replay.vision import evaluate
with tempfile.TemporaryDirectory() as tmp:
 p=Path(tmp)/'capture';mock_fetch(p)
 f=evaluate(p,accept=True,as_of=1795392000)
 print(json.dumps(f))
`],{cwd:root,encoding:'utf8'});
for(const width of [390,1920])test(`Vision historical label never changes live account or chart ${width}`,async({page})=>{
 await page.setViewportSize({width,height:width===390?844:1080});
 await page.route('https://api.exchange.coinbase.com/**',r=>r.abort());
 await page.routeWebSocket('wss://ws-feed.exchange.coinbase.com',()=>{});await page.goto('/');
 const balance=await page.locator('#paperBalance').innerText(),title=await page.locator('#chartTitle').innerText();
 const f=JSON.parse(raw);f.receipt_utc=new Date().toISOString().replace(/\.\d{3}Z$/,'Z');f.protocol.receipt_utc=f.receipt_utc;
 await page.locator('#paperFile').setInputFiles({name:'MOCK-vision-contract.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(f))});
 await expect(page.locator('#paperSnapshot')).toContainText('BINANCE BTC/USDT SPOT — HISTORICAL PERSONAL BACKTEST — NOT LIVE — NOT ETORO QUOTE');
 await expect(page.locator('#paperComparison')).toContainText('must not power live signals');
 await expect(page.locator('#paperComparison')).toContainText('CC BY-NC-SA 4.0');
 await expect(page.locator('#paperBalance')).toHaveText(balance);await expect(page.locator('#chartTitle')).toHaveText(title);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});
