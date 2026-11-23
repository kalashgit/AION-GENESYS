import {test,expect} from '@playwright/test';
import fs from 'node:fs';
const reportPath=process.env.FEAT02_INSPECTION || new URL('../fixtures/feat02-inspection.json',import.meta.url).pathname;
for(const size of [{width:390,height:844},{width:1920,height:1080}]){
 test(`read-only FEAT02 outcomes ${size.width}`,async({page},testInfo)=>{
  await page.setViewportSize(size);await page.goto('/feat02.html');
  await page.locator('#report').setInputFiles(reportPath);
  await expect(page.getByRole('status')).toHaveText('Local synthetic artifact loaded · no external upload');
  await expect(page.locator('tbody tr')).toHaveCount(21);
  await expect(page.locator('#inspection')).toContainText('PENDING_HUMAN_REVIEW');
  await expect(page.locator('button')).toHaveCount(0);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.locator('#report').focus();await expect(page.locator('#report')).toBeFocused();
  await page.screenshot({path:testInfo.outputPath('inspection.png')});
 });
}
test('unsafe and HTML-injected artifact rejected',async({page})=>{
 const r=JSON.parse(fs.readFileSync(reportPath));r.live_orders=1;r.experiment_id='<img src=x onerror=alert(1)>';
 await page.goto('/feat02.html');await page.locator('#report').setInputFiles({name:'unsafe.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(r))});
 await expect(page.getByRole('status')).toContainText('Invalid or unsafe');
 await expect(page.locator('#inspection img')).toHaveCount(0);
});
