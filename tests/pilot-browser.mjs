// Explicit pilot acceptance test. Use a disposable local pilot; saves fictional reports.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = process.env.PORTAL_TEST_URL;
if (!base) throw new Error('Set PORTAL_TEST_URL to the authorized pilot. This test saves synthetic reports.');
const output = process.env.PORTAL_TEST_OUTPUT || './var/pilot-evidence';
await mkdir(output, {recursive:true});
const browser = await chromium.launch({headless:true});
const results = [];
try {
  for (const viewport of [{name:'desktop',width:1440,height:1100},{name:'tablet',width:768,height:1024},{name:'phone',width:390,height:844},{name:'small-phone',width:320,height:740}]) {
    const page = await browser.newPage({viewport:{width:viewport.width,height:viewport.height}});
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(base);
    await page.locator('#report-form').waitFor({state:'visible'});
    assert.equal(await page.locator('#portal-nav').isVisible(), true);
    assert.equal(await page.locator('#portal-nav a[href="/leadership"]').count(), 1);
    assert.equal(await page.locator('#portal-nav a[href="/supervisor"]').count(), 0);
    assert.match(await page.locator('.notice').textContent(), /saved on the central server/);
    await page.locator('[data-locale=it]').click();
    assert.match(await page.locator('.notice').textContent(), /salvate sul server centrale/);
    await page.locator('[data-locale=es]').click();
    assert.match(await page.locator('.notice').textContent(), /guardan en el servidor central/);
    await page.locator('[data-locale=en]').click();
    await page.locator('#submit-report').click();
    assert.equal(await page.locator('#error-summary').isVisible(),true);
    await page.locator('#employee').selectOption('demo-employee-01');
    await page.locator('.line-button').first().click();
    await page.locator('#machine').selectOption('demo-l01-m1');
    await page.locator('#problem').selectOption('mechanical');
    await page.locator('#component').selectOption('drive');
    await page.locator('#part').selectOption('DEMO-L01-M1-P1');
    await page.locator('#start').selectOption('23:45');
    await page.locator('#end').selectOption('00:15');
    await page.locator('#start-add-date').click();
    await page.locator('#start-date').fill('2026-12-04');
    await page.locator('#end-add-date').click();
    await page.locator('#end-date').fill('2026-12-05');
    await page.locator('#description').fill(`Fictional pilot acceptance test: ${viewport.name}. No workplace data.`);
    await page.screenshot({path:`${output}/${viewport.name}-filled.png`,fullPage:true});
    let first = true;
    const ids = [];
    await page.route('**/api/reports', async route => {
      ids.push(route.request().postDataJSON().reportId);
      if (first) {
        first = false;
        const response = await route.fetch(); // Server saves, but the browser loses the receipt.
        assert.equal(response.status(),200);
        await route.abort('failed');
      } else await route.continue();
    });
    await page.locator('#submit-report').click();
    await page.locator('#error-summary').waitFor({state:'visible'});
    assert.equal(await page.locator('#report-form').isVisible(), true);
    assert.match(await page.locator('#description').inputValue(), /Fictional pilot/);
    await page.locator('#submit-report').click();
    await page.locator('#confirmation').waitFor({state:'visible'});
    const receipt = JSON.parse(await page.locator('#report-json').textContent());
    assert.equal(receipt.mode,'server-pilot');
    assert.deepEqual(receipt.component,{id:'drive',name:'Drive assembly'});
    assert.equal(receipt.downtime.durationMinutes,30);
    assert.equal(receipt.downtime.crossesMidnight,true);
    assert.equal(receipt.downtime.multiDay,true);
    assert.equal(receipt.downtime.durationDays,30/1440);
    assert.equal(receipt.downtime.startDate,'2026-12-04');
    assert.equal(receipt.downtime.endDate,'2026-12-05');
    assert.equal(ids.length,2);
    assert.equal(ids[0],ids[1]);
    assert.match(await page.locator('#confirmation-title').textContent(), /saved/);
    await page.screenshot({path:`${output}/${viewport.name}-saved.png`,fullPage:true});
    await page.locator('#start-new').click();
    assert.equal(await page.locator('#description').inputValue(),'');
    assert.equal(await page.locator('#start-date').inputValue(),'');
    assert.equal(await page.locator('#end-date').inputValue(),'');
    assert.equal(await page.locator('#start-date').isVisible(),false);
    assert.equal(await page.locator('#end-date').isVisible(),false);
    await page.reload();
    await page.locator('#report-form').waitFor({state:'visible'});
    assert.equal(await page.locator('#description').inputValue(),'');
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth),true);
    assert.deepEqual(errors,[]);
    results.push({viewport,reportId:receipt.reportId,checks:'saved report, midnight math, lost-response retry uses same ID, form preserved on failure, new-report/reload reset, no overflow or JavaScript errors'});
    await page.close();
  }
  await writeFile(`${output}/results.json`,JSON.stringify({testedAt:new Date().toISOString(),base,browser:browser.version(),results},null,2));
  console.log(JSON.stringify({passed:results.length,reports:results.map(r=>r.reportId)}));
} finally { await browser.close(); }
