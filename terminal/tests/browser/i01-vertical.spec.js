// Actual pinned Python Lab report -> existing Genesis/Oracle DOM.
// The offline fixtures in the separate ordinary browser tests are NOT substitutes.
import { test, expect } from '@playwright/test';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const reportFile=process.env.I01_CAMPAIGN_REPORT ||
    fileURLToPath(new URL('../../../artifacts/i01-lab-report.json',import.meta.url));
const reportAvailable=existsSync(reportFile);
async function isolated(page){
 await page.route('https://api.exchange.coinbase.com/**',r=>r.abort());
 await page.routeWebSocket('wss://ws-feed.exchange.coinbase.com',()=>{});
}
function localFile(data){return{
  name:'i01-real-python-generated-synthetic.json',
  mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))
};}
for(const viewport of [{width:390,height:844},{width:1920,height:1080}]){
 test('I01 pinned Python source renders in real Oracle terminal '+viewport.width, async({page})=>{
  test.skip(!reportAvailable,'Requires generated actual Python campaign.run artifact');
  const errors=[],externalOrders=[];
  page.on('pageerror',err=>errors.push(err.message));
  page.on('request',req=>{
   if(/etoro\.com|\/trading\/execution|\/orders(?:\?|\/|$)/i.test(req.url()))
      externalOrders.push(req.url());
  });
  await page.setViewportSize(viewport);
  await isolated(page);
  const realPythonOutput=JSON.parse(readFileSync(reportFile,'utf8'));
  expect(realPythonOutput.schema).toBe('CampaignResearchCycle/1');
  expect(realPythonOutput.trials).toHaveLength(3);
  await page.goto('/');
  await expect(page.locator('#paperBuy')).toBeDisabled();
  await page.locator('#paperFile').setInputFiles(localFile(realPythonOutput));
  await expect(page.locator('#paperSnapshot')).toContainText('SYNTHETIC ONLY');
  await expect(page.locator('#paperSnapshot')).toContainText('NOT LIVE');
  await expect(page.locator('#paperComparison')).toContainText('Lab ID '+realPythonOutput.experiment_id);
  await expect(page.locator('#paperComparison')).toContainText('cost_factor_1x');
  await expect(page.locator('#paperComparison')).toContainText('cost_factor_2x');
  await expect(page.locator('#paperComparison')).toContainText('cost_factor_5x');
  await expect(page.locator('#paperComparison')).toContainText('Independent promotion DENIED');
  await expect(page.getByRole('heading',{name:'Genesis research · evidence overview'})).toBeVisible();
  await expect(page.getByRole('heading',{name:'After-cost experimental trials'})).toBeVisible();
  await expect(page.getByRole('heading',{name:'Genesis research decision'})).toBeVisible();
  await page.locator('.lab-chain summary').click();
  await expect(page.locator('.lab-chain')).toContainText('SELF-HASHED / NOT SIGNED');
  await expect(page.locator('.lab-chain')).toContainText('#0 REGISTERED');
  await expect(page.locator('.lab-chain')).toContainText('#8 FUTURE_WORK_PROPOSED');
  await expect(page.locator('.lab-chain')).toContainText(realPythonOutput.event_log_head_sha256);
  await expect(page.locator('#paperComparison')).toContainText('Real market returns: NOT MEASURED');
  await expect(page.locator('#paperBalance')).toContainText('0 fills');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  expect(externalOrders).toEqual([]);
  expect(errors).toEqual([]);
  await page.screenshot({path:'artifacts/i01-oracle-'+viewport.width+'.png',fullPage:true});
 });
}
test('I01 post-import tamper and forbidden execution authority fail closed',async({page})=>{
 test.skip(!reportAvailable,'Requires generated actual Python campaign.run artifact');
 const original=JSON.parse(readFileSync(reportFile,'utf8'));
 await isolated(page);
 await page.goto('/');
 await page.locator('#paperFile').setInputFiles(localFile(original));
 await expect(page.locator('#paperComparison')).toContainText('cost_factor_1x');
 const tampered=structuredClone(original);
 tampered.event_log[2].payload.fake_performance_approval='5%';
 await page.locator('#paperFile').setInputFiles(localFile(tampered));
 await expect(page.locator('#paperSnapshot')).toContainText('Snapshot rejected');
 await expect(page.locator('#paperComparison')).toBeEmpty();
 const forged=structuredClone(original);
 forged.broker_orders=1;
 await page.locator('#paperFile').setInputFiles(localFile(forged));
 await expect(page.locator('#paperSnapshot')).toContainText('Snapshot rejected');
 await expect(page.locator('#paperComparison')).toBeEmpty();
 await expect(page.locator('#paperBuy')).toBeDisabled();
});
