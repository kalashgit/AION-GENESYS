import { test, expect } from '@playwright/test';
async function feeds(page) {
 await page.route('https://api.exchange.coinbase.com/**', async route => {
  const u=new URL(route.request().url());const sec=Number(u.searchParams.get('granularity')||300);const start=Date.parse(u.searchParams.get('start'));const end=Date.parse(u.searchParams.get('end'));const rows=[];
  for(let t=Math.ceil(start/sec/1000)*sec*1000;t<=end;t+=sec*1000)rows.push([t/1000,99,104,100,102,7]);
  await route.fulfill({json:rows.reverse()});
 });
 await page.routeWebSocket('wss://ws-feed.exchange.coinbase.com',ws=> { ws.onMessage(()=>{
  const now=Date.now(); for(let i=0;i<25;i++)ws.send(JSON.stringify({type:'match',product_id:'BTC-USD',trade_id:i,time:new Date(now-(24-i)*15000).toISOString(),price:String(100+i/10),size:'0.1'}));
  // Duplicate must not change OHLC or volume.
  ws.send(JSON.stringify({type:'match',product_id:'BTC-USD',trade_id:24,time:new Date(now).toISOString(),price:'99999',size:'10'}));
 }); });
}
test('independent interval/range, detail, fit all and no duplicate trade price',async({page})=>{
 await feeds(page);await page.goto('/');await expect(page.locator('#price')).toHaveText('$102.40');
 await page.locator('[data-range="week"]').click();await expect(page.locator('#resolution')).toContainText('1h overview');
 await page.locator('[data-seconds="30"]').click();await expect(page.locator('[data-range="week"]')).toHaveClass('active');await expect(page.locator('#chartTitle')).toContainText('30s selected · 7d range');
 await page.locator('#zoomIn').click();await expect(page.locator('#resolution')).toHaveText('30s candles');await expect(page.locator('#sourceNote')).toContainText('uncollected history unavailable');
 await page.locator('#fitAll').click();await expect(page.locator('#resolution')).toContainText('1h overview');
 await page.locator('[data-seconds="900"]').click();await page.locator('#zoomIn').click();await expect(page.locator('#resolution')).toHaveText('15m candles');
 await expect(page.locator('#candleCount')).not.toHaveText('0 candles');
});
test('focus, pause, crosshair and saved preferences',async({page})=>{
 await feeds(page);await page.goto('/');await expect(page.locator('#price')).toContainText('102.40');
 await page.locator('#chart').hover();await expect(page.locator('#inspection')).toContainText('UTC · O');
 await page.locator('#follow').click();await expect(page.locator('#follow')).toHaveText('Resume live');await page.locator('#follow').click();
 await page.locator('#focusMode').click();await expect(page.locator('.pricebar')).toBeHidden();
 await page.locator('[data-seconds="60"]').click();await page.reload();await expect(page.locator('[data-seconds="60"]')).toHaveClass('active');
});
for(const viewport of [{width:1920,height:1080},{width:390,height:844}])test(`layout ${viewport.width}`,async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.setViewportSize(viewport);await feeds(page);await page.goto('/');await expect(page.locator('#price')).toContainText('102.40');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 const chart=await page.locator('#chart').boundingBox();expect(chart.width).toBeGreaterThan(300);expect(chart.height).toBeGreaterThan(300);
 await page.locator('#tvMode').focus();await page.keyboard.press('Enter');await expect(page.locator('#tvMode')).toHaveAttribute('aria-pressed',viewport.width===1920?'false':'true');
 await page.screenshot({path:`artifacts/terminal-${viewport.width}.png`,fullPage:true});expect(errors).toEqual([]);
});
test('KLineChart candidate receives true 15s trade bars',async({page})=>{const errors=[];page.on('pageerror',e=>errors.push(e.message));await feeds(page);await page.goto('/prototype.html');await expect(page.locator('#candidateStatus')).toContainText('LIVE');await expect(page.locator('#candidate canvas').first()).toBeVisible();await page.locator('#line').click();await page.locator('#clear').click();expect(errors).toEqual([]);});
test('stale state and market changes do not retain prior price',async({page})=>{await feeds(page);await page.goto('/');await expect(page.locator('#price')).toContainText('102.40');await page.clock.install();await page.clock.fastForward(17000);await expect(page.locator('#status')).toContainText('STALE');await page.locator('#market').selectOption('ETH-USD');await expect(page.locator('#price')).toHaveText('—');await expect(page.locator('#chartTitle')).toContainText('ETH / USD');});
test('remote direction moves focus, preserves range and selected interval',async({page})=>{await feeds(page);await page.goto('/');await page.locator('[data-range="four"]').click();await page.locator('[data-seconds="15"]').focus();await page.keyboard.press('ArrowRight');await expect(page.locator('[data-seconds="30"]')).toBeFocused();await page.keyboard.press('Enter');await expect(page.locator('[data-range="four"]')).toHaveClass('active');await expect(page.locator('#resolution')).toContainText('1m overview');});
test('sub-minute detail does not double-count shared candle volume', async ({page}) => {
 await page.route('https://api.exchange.coinbase.com/**',route=>route.fulfill({json:[[Math.floor(Date.now()/3600000)*3600-3600,99,104,100,102,7]]}));
 let stream;
 await page.routeWebSocket('wss://ws-feed.exchange.coinbase.com', ws => {stream=ws;ws.onMessage(()=>ws.send(JSON.stringify({type:'match',product_id:'BTC-USD',trade_id:1,time:new Date().toISOString(),price:'100',size:'2'})));});
 await page.goto('/');await expect(page.locator('#price')).toHaveText('$100.00');
 await page.locator('[data-range="week"]').click();
 await expect(page.locator('#candleCount')).not.toHaveText('0 candles');
 await page.locator('#zoomIn').click();await expect(page.locator('#sourceNote')).toContainText('uncollected history unavailable');
 await page.evaluate(()=>window.dispatchEvent(new Event('pagehide')));
 const before=await page.evaluate(()=>JSON.parse(localStorage.getItem('aion.chart.v2.BTC-USD.15')));
 stream.send(JSON.stringify({type:'match',product_id:'BTC-USD',trade_id:2,time:new Date().toISOString(),price:'101',size:'3'}));
 await expect(page.locator('#price')).toHaveText('$101.00');
 await page.evaluate(()=>window.dispatchEvent(new Event('pagehide')));
 const after=await page.evaluate(()=>JSON.parse(localStorage.getItem('aion.chart.v2.BTC-USD.15')));
 expect(after.reduce((n,c)=>n+c.v,0)-before.reduce((n,c)=>n+c.v,0)).toBe(3);
});
test('week minute detail survives a new live trade',async({page})=>{
 let stream;
 await page.route('https://api.exchange.coinbase.com/**',async route=>{
  const u=new URL(route.request().url()),sec=Number(u.searchParams.get('granularity')),start=Date.parse(u.searchParams.get('start')),end=Date.parse(u.searchParams.get('end')),rows=[];
  for(let t=start;t<=end;t+=sec*1000)rows.push([t/1000,99,104,100,102,7]);
  await route.fulfill({json:rows});
 });
 await page.routeWebSocket('wss://ws-feed.exchange.coinbase.com',ws=>{stream=ws;});
 await page.goto('/');await page.locator('[data-seconds="60"]').click();await page.locator('[data-range="week"]').click();
 await expect(page.locator('#resolution')).toContainText('1h overview');await expect(page.locator('#candleCount')).not.toHaveText('0 candles');
 await page.locator('#zoomIn').click();await expect(page.locator('#sourceNote')).toContainText('detailed 1m');
 const count=Number((await page.locator('#candleCount').textContent()).replace(/\D/g,''));expect(count).toBeGreaterThan(10000);
 stream.send(JSON.stringify({type:'match',product_id:'BTC-USD',trade_id:10,time:new Date().toISOString(),price:'103',size:'1'}));
 await expect(page.locator('#price')).toHaveText('$103.00');
 const after=Number((await page.locator('#candleCount').textContent()).replace(/\D/g,''));expect(after).toBeGreaterThanOrEqual(count);
 await page.locator('#chart').focus();await page.keyboard.press('ArrowUp');await expect(page.locator('#chart')).not.toBeFocused();
});
test('delayed and invalid trades cannot report LIVE',async({page})=>{
 await page.route('https://api.exchange.coinbase.com/**',route=>route.fulfill({json:[]}));let stream;
 await page.routeWebSocket('wss://ws-feed.exchange.coinbase.com',ws=>{stream=ws;});await page.goto('/');
 const trade={type:'match',product_id:'BTC-USD',trade_id:1,time:new Date(Date.now()-60000).toISOString(),price:'100',size:'1'};
 stream.send(JSON.stringify(trade));await expect(page.locator('#status')).toContainText('STALE');await expect(page.locator('#feedAge')).not.toHaveText('0s ago');
 stream.send(JSON.stringify({...trade,trade_id:2,time:new Date().toISOString(),price:'NaN'}));await expect(page.locator('#price')).toHaveText('$100.00');
});

test('default TV fits 1080p without scrolling and keeps chart focus visible',async({page})=>{
 await page.setViewportSize({width:1920,height:1080});await feeds(page);await page.goto('/');
 await expect(page.locator('body')).toHaveClass('tv-mode');
 expect(await page.evaluate(()=>document.documentElement.scrollHeight)).toBeLessThanOrEqual(1080);
 await page.locator('#chart').focus();await page.keyboard.press('ArrowUp');await expect(page.locator('#chart')).not.toBeFocused();
 await page.screenshot({path:'artifacts/tv-default-1080.png',fullPage:true});
});
