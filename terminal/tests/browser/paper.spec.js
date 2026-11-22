import { test, expect } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const root=fileURLToPath(new URL('../../../',import.meta.url));
const feed=JSON.parse(execFileSync('python3',['-c',`
import json
from genesis_knowledge.market_replay.observations import parse_response
from genesis_knowledge.market_replay.portfolio import make_feed
start=1795305600
raw=json.dumps([[start+i*300,90+i,110+i,100+i,102+i,7] for i in range(60)]).encode()
obs=parse_response(raw,start=start,end=start+18000,seconds=300,received=start+30000,requested=start+29999)
feed=make_feed(obs)
feed['data_class']='SYNTHETIC_FIXTURE'  # Clearly label mocked observations in screenshots.
print(json.dumps(feed))
`],{cwd:root,encoding:'utf8'}));
const minute=1795305600000;
async function offline(page){
 await page.route('https://api.exchange.coinbase.com/**',r=>r.abort());
 await page.routeWebSocket('wss://ws-feed.exchange.coinbase.com',()=>{});
}
for(const width of [390,1920])test(`paper panel local replay and layout ${width}`,async({page})=>{
 await page.setViewportSize({width,height:width===390?844:1080});await offline(page);await page.goto('/');
 await expect(page.locator('#paperBuy')).toBeDisabled();
 await page.locator('#paperFile').setInputFiles({name:'feed.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(feed))});
 await expect(page.locator('#paperSnapshot')).toContainText('HISTORICAL / STALE');
 await expect(page.locator('#paperComparison')).toContainText('BLOCKED_PROVIDER_AI_TERMS');
 await expect(page.locator('#paperComparison')).toContainText('buy_hold:');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 if(width===1920){await page.locator('#paperReset').focus();await page.keyboard.press('ArrowRight');await expect(page.locator('#paperExport')).toBeFocused();}
 await page.screenshot({path:`artifacts/paper-${width}.png`,fullPage:true});
});
test('manual next-minute paper buy, close, reload, reset confirmation; no broker calls',async({page})=>{
 await page.clock.install({time:new Date(minute+1000)});let stream;const broker=[];
 page.on('request',r=>{if(/etoro|\/api\/(?!genesys)/.test(r.url()))broker.push(r.url());});
 await page.route('https://api.exchange.coinbase.com/**',r=>r.abort());
 await page.routeWebSocket('wss://ws-feed.exchange.coinbase.com',ws=>{stream=ws;ws.onMessage(()=>ws.send(JSON.stringify({type:'match',product_id:'BTC-USD',trade_id:1,time:new Date(minute+1000).toISOString(),price:'100.00',size:'1'})));});
 await page.goto('/');await expect(page.locator('#paperBuy')).toBeEnabled();await page.locator('#paperBuy').click();
 await expect(page.locator('#paperNotice')).toContainText('pending');await expect(page.locator('#paperBalance')).toContainText('0 fills');
 await page.clock.fastForward(30000);
 stream.send(JSON.stringify({type:'match',product_id:'BTC-USD',trade_id:10,time:new Date(minute+31000).toISOString(),price:'100.01',size:'1'}));
 await expect(page.locator('#price')).toHaveText('$100.01');await page.clock.fastForward(29000);
 stream.send(JSON.stringify({type:'match',product_id:'BTC-USD',trade_id:2,time:new Date(minute+60000).toISOString(),price:'100.00',size:'1'}));
 await expect(page.locator('#paperBalance')).toContainText('1 fills');await expect(page.locator('#paperNotice')).toContainText('SIMULATED / NOT BROKER FILLED');
 await page.clock.fastForward(1000);await page.locator('#paperClose').click();await page.clock.fastForward(30000);
 stream.send(JSON.stringify({type:'match',product_id:'BTC-USD',trade_id:11,time:new Date(minute+91000).toISOString(),price:'100.01',size:'1'}));
 await expect(page.locator('#price')).toHaveText('$100.01');await page.clock.fastForward(29000);
 stream.send(JSON.stringify({type:'match',product_id:'BTC-USD',trade_id:3,time:new Date(minute+120000).toISOString(),price:'101.00',size:'1'}));
 await expect(page.locator('#paperBalance')).toContainText('2 fills');await expect(page.locator('#paperBalance')).toContainText('BTC 0.00000000');
 await page.reload();await expect(page.locator('#paperBalance')).toContainText('2 fills');
 page.once('dialog',d=>d.dismiss());await page.locator('#paperReset').click();await expect(page.locator('#paperBalance')).toContainText('2 fills');
 page.once('dialog',d=>d.accept());await page.locator('#paperReset').click();await expect(page.locator('#paperBalance')).toContainText('0 fills');expect(broker).toEqual([]);
});
test('corrupt stored journal blocks practice and malformed snapshot clears prior comparison',async({page})=>{
 await offline(page);await page.addInitScript(()=>localStorage.setItem('aion.manual.paper.v1','{"schema":"bad","journal":[]}'));await page.goto('/');
 await expect(page.locator('#paperNotice')).toContainText('Stored journal rejected');await expect(page.locator('#paperBuy')).toBeDisabled();
 await page.locator('#paperFile').setInputFiles({name:'feed.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(feed))});
 await expect(page.locator('#paperComparison')).toContainText('buy_hold');
 await page.locator('#paperFile').setInputFiles({name:'bad.json',mimeType:'application/json',buffer:Buffer.from('{"broker_enabled":true}')});
 await expect(page.locator('#paperSnapshot')).toContainText('Snapshot rejected');await expect(page.locator('#paperComparison')).toBeEmpty();
});
