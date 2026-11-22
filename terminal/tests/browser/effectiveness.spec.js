import {test,expect} from '@playwright/test';import {execFileSync} from 'node:child_process';import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../../../',import.meta.url));const raw=execFileSync('python3',['-m','genesis_knowledge.tests.iteration_feed_fixture'],{cwd:root,encoding:'utf8'});
for(const width of [390,1920])test(`Run3 founder report preserves live state at ${width}`,async({page})=>{
 await page.setViewportSize({width,height:width===390?844:1080});await page.route('https://api.exchange.coinbase.com/**',r=>r.abort());await page.routeWebSocket('wss://ws-feed.exchange.coinbase.com',()=>{});await page.goto('/');
 const balance=await page.locator('#paperBalance').innerText(),chart=await page.locator('#chartTitle').innerText();
 await page.locator('#paperFile').setInputFiles({name:'SYNTHETIC-Run3.json',mimeType:'application/json',buffer:Buffer.from(raw)});
 await expect(page.locator('#paperSnapshot')).toContainText('SYNTHETIC_CONTRACT_FIXTURE');
 for(const text of ['Learning A','Learning B','Separate efficiency','CONTROL ema20_50_4h','CONTROL donchian20_10','No promotion'])await expect(page.locator('#paperComparison')).toContainText(text);
 await expect(page.locator('#paperBalance')).toHaveText(balance);await expect(page.locator('#chartTitle')).toHaveText(chart);expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});
