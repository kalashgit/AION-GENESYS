import {test,expect} from '@playwright/test';import {execFileSync} from 'node:child_process';import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../../../',import.meta.url));
const raw=execFileSync('python3',['-c',`
import json,tempfile
from pathlib import Path
from genesis_knowledge.tests.test_binance_vision import mock_fetch,NOW
from genesis_knowledge.evaluation_lab.engine import diagnose
with tempfile.TemporaryDirectory() as tmp:
 p=Path(tmp);mock_fetch(p/'capture');print(json.dumps(diagnose(p/'capture',p/'out',accept=True,as_of=NOW,contract_fixture=True)))
`],{cwd:root,encoding:'utf8'});
for(const width of [390,1920])test(`evaluation lab is read-only and responsive ${width}`,async({page})=>{
 await page.setViewportSize({width,height:width===390?844:1080});await page.route('https://api.exchange.coinbase.com/**',r=>r.abort());await page.routeWebSocket('wss://ws-feed.exchange.coinbase.com',()=>{});await page.goto('/');
 const balance=await page.locator('#paperBalance').innerText(),chart=await page.locator('#chartTitle').innerText();
 await page.locator('#paperFile').setInputFiles({name:'SYNTHETIC-lab-contract.json',mimeType:'application/json',buffer:Buffer.from(raw)});
 await expect(page.locator('#paperSnapshot')).toContainText('EXPOSED_DIAGNOSTIC');await expect(page.locator('#paperComparison')).toContainText('0× diagnostic only');await expect(page.locator('#paperComparison')).toContainText('block bootstrap');
 await expect(page.locator('#paperComparison figure')).toBeAttached();await expect(page.locator('#paperBalance')).toHaveText(balance);await expect(page.locator('#chartTitle')).toHaveText(chart);
 const rows=page.locator('#paperComparison figure > div');await expect(rows).toHaveCount(6);
 for(const row of await rows.all())expect((await row.boundingBox()).height).toBeLessThan(24);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});
