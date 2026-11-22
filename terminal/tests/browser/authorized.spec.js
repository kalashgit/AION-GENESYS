import {test,expect} from '@playwright/test';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../../../',import.meta.url));
const raw=execFileSync('python3',['-c',`
import json,tempfile
from pathlib import Path
from genesis_knowledge.market_replay.authorized import demo
with tempfile.TemporaryDirectory() as tmp:print(json.dumps(demo(Path(tmp)/'demo')))
`],{cwd:root,encoding:'utf8'});
for(const width of [390,1920])test(`authorized research identity remains separate at ${width}`,async({page})=>{
 await page.setViewportSize({width,height:width===390?844:1080});
 await page.route('https://api.exchange.coinbase.com/**',r=>r.abort());
 await page.routeWebSocket('wss://ws-feed.exchange.coinbase.com',()=>{});await page.goto('/');
 const before=await page.locator('#paperBalance').innerText(),title=await page.locator('#chartTitle').innerText();
 await page.locator('#paperFile').setInputFiles({name:'synthetic-feed-v2.json',mimeType:'application/json',buffer:Buffer.from(raw)});
 await expect(page.locator('#paperSnapshot')).toContainText('SYNTHETIC_LAB / SYNTHETIC_SPOT / BTC-USD SPOT TRADE_LAST');
 await expect(page.locator('#paperSnapshot')).toContainText('VERIFIED_SYNTHETIC_ONLY');
 await expect(page.locator('#paperSnapshot')).toContainText('NOT A BROKER QUOTE');
 await expect(page.locator('#paperSnapshot')).toContainText('REAL_EVALUATION_NOT_EXECUTED');
 await expect(page.locator('#paperComparison')).toContainText('max DD');
 await expect(page.locator('#paperComparison')).toContainText('2× / 5×');
 await expect(page.locator('#paperBalance')).toHaveText(before);await expect(page.locator('#chartTitle')).toHaveText(title);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await page.locator('#paperSnapshot').scrollIntoViewIfNeeded();
 await page.screenshot({path:`artifacts/pr8-synthetic-${width}.png`,fullPage:true});
 const f=JSON.parse(raw);f.rights.status='VERIFIED_INTERNAL_RESEARCH';
 await page.locator('#paperFile').setInputFiles({name:'forged.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(f))});
 await expect(page.locator('#paperSnapshot')).toContainText('Snapshot rejected');await expect(page.locator('#paperComparison')).toBeEmpty();
});
