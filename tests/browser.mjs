// Optional development harness. No browser dependency is loaded by the portal.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = resolve(fileURLToPath(new URL('../', import.meta.url)));
const evidence = resolve(root, 'evidence');
const fixture = JSON.parse(await readFile(resolve(root,'data/config.example.json')));
await mkdir(evidence,{recursive:true});
const types = {'.html':'text/html','.css':'text/css','.js':'text/javascript','.json':'application/json'};
const server = createServer(async (req,res) => {
  try {
    const pathname = new URL(req.url,'http://localhost').pathname;
    if (pathname === '/data/config.json') {
      res.setHeader('Content-Type','application/json');
      // A stale pilot flag cannot turn a static page into a network submitter.
      return res.end(JSON.stringify({...fixture,submissionMode:'server-pilot'}));
    }
    const path = resolve(root, '.' + decodeURIComponent(pathname).replace(/\/$/,'/index.html'));
    if(!path.startsWith(root + sep) && path !== root) throw new Error('Out of root');
    res.setHeader('Content-Type',types[extname(path)] || 'application/octet-stream');
    res.end(await readFile(path));
  } catch {res.statusCode=404;res.end('Not found');}
});
await new Promise(done => server.listen(0,'127.0.0.1',done));
let browser;
const results = [];
try {
  browser = await chromium.launch({headless:true});
  for(const viewport of [{name:'desktop',width:1440,height:1100},{name:'tablet',width:768,height:1024},{name:'mobile',width:390,height:844},{name:'small-mobile',width:320,height:740}]) {
    const context = await browser.newContext({viewport:{width:viewport.width,height:viewport.height}});
    const page = await context.newPage();
    const errors = [], requests = [];
    page.on('pageerror',error=>errors.push(error.message));
    page.on('request',request=>requests.push({url:request.url(),method:request.method()}));
    await page.goto(base());
    await page.locator('#report-form').waitFor({state:'visible'});
    assert.equal(await page.locator('[data-locale]').count(),3);
    assert.equal(await page.locator('html').getAttribute('lang'),'en');
    assert.equal(await page.locator('[data-locale=en]').getAttribute('aria-pressed'),'true');
    assert.equal(await page.locator('#employee-search,input[type=search]').count(),0);
    assert.equal(await page.locator('.line-button').count(),fixture.lines.length);
    assert.equal(await page.locator('#employee option').count(),fixture.employees.length+1);
    assert.equal(await page.locator('#machine').isDisabled(),true);
    assert.equal(await page.locator('#part').isDisabled(),true);
    assert.match(await page.locator('.notice').textContent(),/not sent or saved/);
    const order = await page.locator('#report-form').evaluate(form=>[...form.querySelectorAll('#employee,#line-buttons,#machine,#problem,#component,#part,#start,#end,#duration,#description,#submit-report')].map(node=>node.id));
    assert.deepEqual(order,['employee','line-buttons','machine','problem','component','part','start','end','duration','description','submit-report']);
    for (const side of ['start','end']) {
      assert.equal(await page.locator(`#${side}-date`).isVisible(),false);
      assert.equal(await page.locator(`#${side}-add-date`).getAttribute('aria-expanded'),'false');
    }
    await page.locator('#submit-report').click();
    assert.equal(await page.locator('#error-summary').isVisible(),true);
    await page.locator('#employee').selectOption(fixture.employees[0].id);
    const firstLine=fixture.lines[0], firstMachine=firstLine.machines[0];
    await page.locator('.line-button').first().click();
    await page.locator('#machine').selectOption(firstMachine.id);
    const firstType=firstMachine.problemTypes[0], firstComponent=firstType.components[0];
    await page.locator('#problem').selectOption(firstType.id);
    await page.locator('#component').selectOption(firstComponent.id);
    await page.locator('#part').selectOption(firstComponent.parts[0].id);
    const otherComponent=firstType.components.at(-1);
    await page.locator('#component').selectOption(otherComponent.id);
    assert.equal(await page.locator('#part').inputValue(),'');
    assert.deepEqual(await page.locator('#part option').evaluateAll(nodes=>nodes.map(n=>n.value)),['',...otherComponent.parts.map(p=>p.id)]);
    if(firstLine.machines.length>1) {
      const other=firstLine.machines[1];
      await page.locator('#machine').selectOption(other.id);
      assert.equal(await page.locator('#part').inputValue(),'');
      assert.equal(await page.locator('#component').isDisabled(),true);
      assert.equal(await page.locator('#part').isDisabled(),true);
      assert.deepEqual(await page.locator('#problem option').evaluateAll(nodes=>nodes.map(n=>n.value)),['',...other.problemTypes.map(p=>p.id)]);
    }
    const line=fixture.lines.at(-1), machine=line.machines[0];
    await page.locator('.line-button').last().click();
    assert.equal(await page.locator('#machine').inputValue(),'');
    assert.equal(await page.locator('#part').inputValue(),'');
    assert.equal(await page.locator('#part').isDisabled(),true);
    assert.deepEqual(await page.locator('#machine option').evaluateAll(nodes=>nodes.map(n=>n.value)),['',...line.machines.map(m=>m.id)]);
    await page.locator('#machine').selectOption(machine.id);
    const selectedType=machine.problemTypes[0], selectedComponent=selectedType.components[0];
    await page.locator('#problem').selectOption(selectedType.id);
    await page.locator('#component').selectOption(selectedComponent.id);
    await page.locator('#part').selectOption(selectedComponent.parts[0].id);
    for(const id of ['start','end']) assert.equal(await page.locator(`#${id} option`).count(),97);
    assert.ok(await page.locator('#start option').evaluateAll(nodes=>nodes.slice(1).every(n=>/:(00|15|30|45)$/.test(n.value))));
    await page.locator('#start').selectOption('08:00');
    await page.locator('#end').selectOption('09:15');
    assert.match(await page.locator('#duration').textContent(),/75 min.*1.25 hours/);
    await page.locator('#start').selectOption('23:45');
    await page.locator('#end').selectOption('00:15');
    assert.match(await page.locator('#duration').textContent(),/30 min.*0.50 hours · next day/);
    await page.locator('#description').fill('   ');
    await page.locator('#submit-report').click();
    assert.equal(await page.locator('#description').getAttribute('aria-invalid'),'true');
    const description='Fictional feeder stopped. <img src=x onerror=alert(1)>';
    await page.locator('#description').fill(description);
    // A date on either side resolves the absent side to the same date: no implicit wrap.
    await page.locator('#start-add-date').click();
    assert.equal(await page.locator('#start-add-date').getAttribute('aria-expanded'),'true');
    assert.equal(await page.locator('#start-date').getAttribute('type'),'date');
    assert.equal(await page.locator('#start-date').evaluate(el=>el.labels.length),1);
    await page.locator('#start-date').fill('2026-12-04');
    assert.match(await page.locator('#duration').textContent(),/Check dates/);
    await page.locator('#submit-report').click();
    assert.match(await page.locator('#error-summary').textContent(),/before/);
    assert.equal(await page.locator('#confirmation').isVisible(),false);
    const dataBeforeLanguage = await page.locator('#report-form').evaluate(form=>({
      inputs:[...form.querySelectorAll('input,select,textarea')].map(el=>[el.id,el.value]),
      options:[...form.querySelectorAll('option')].map(el=>[el.value,el.textContent]),
      lines:[...form.querySelectorAll('.line-button')].map(el=>[el.dataset.line,el.textContent,el.getAttribute('aria-pressed')])
    }));
    for (const language of [
      {code:'it',employee:'Dipendente',submit:'Invia segnalazione',error:/precedere/,duration:'Controlla le date'},
      {code:'es',employee:'Empleado',submit:'Enviar informe',error:/anteriores/,duration:'Revisa las fechas'},
      {code:'en',employee:'Employee',submit:'Submit Report',error:/before/,duration:'Check dates'}
    ]) {
      await page.locator(`[data-locale=${language.code}]`).click();
      assert.equal(await page.locator('html').getAttribute('lang'),language.code);
      assert.equal(await page.locator('label[for=employee]').textContent(),language.employee);
      assert.equal(await page.locator('#submit-report').textContent(),language.submit);
      assert.match(await page.locator('#error-summary').textContent(),language.error);
      assert.match(await page.locator('#duration').textContent(),new RegExp(language.duration));
      assert.equal(await page.locator('[data-locale][aria-pressed=true]').count(),1);
      assert.deepEqual(await page.locator('#report-form').evaluate(form=>({
        inputs:[...form.querySelectorAll('input,select,textarea')].map(el=>[el.id,el.value]),
        options:[...form.querySelectorAll('option')].map(el=>[el.value,el.textContent]),
        lines:[...form.querySelectorAll('.line-button')].map(el=>[el.dataset.line,el.textContent,el.getAttribute('aria-pressed')])
      })),dataBeforeLanguage);
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,`${language.code} overflow`);
    }
    await page.locator('#end-add-date').click();
    await page.locator('#end-date').fill('2026-12-04');
    await page.locator('#submit-report').click();
    assert.match(await page.locator('#error-summary').textContent(),/before/);
    await page.locator('#end-date').fill('2026-12-05');
    assert.match(await page.locator('#duration').textContent(),/0.0208 days/);
    assert.doesNotMatch(await page.locator('#duration').textContent(),/min|hours/);
    const layout=await page.evaluate(()=>({viewport:innerWidth,documentWidth:document.documentElement.scrollWidth,
      controls:[...document.querySelectorAll('button,input,select,textarea,summary')].filter(el=>el.getClientRects().length).map(el=>({id:el.id,width:el.getBoundingClientRect().width,height:el.getBoundingClientRect().height}))}));
    assert.ok(layout.documentWidth<=layout.viewport,JSON.stringify(layout));
    assert.ok(layout.controls.every(el=>el.width>=44 && el.height>=44),JSON.stringify(layout));
    await page.screenshot({path:resolve(evidence,`${viewport.name}-filled.png`),fullPage:true});
    await page.locator('[data-locale=es]').click();
    await page.locator('#submit-report').click();
    await page.locator('#confirmation').waitFor({state:'visible'});
    const report=JSON.parse(await page.locator('#report-json').textContent());
    assert.equal(report.mode,'local-demo'); assert.equal(report.description,description);
    assert.deepEqual(report.employee,fixture.employees[0]);
    assert.deepEqual(report.line,{id:line.id,name:line.name});
    assert.deepEqual(report.machine,{id:machine.id,name:machine.name});
    assert.deepEqual(report.part,selectedComponent.parts[0]);
    assert.deepEqual(report.component,{id:selectedComponent.id,name:selectedComponent.name});
    assert.deepEqual(report.problem,{id:selectedType.id,name:selectedType.name});
    assert.equal(report.downtime.durationMinutes,30);
    assert.equal(report.downtime.durationDays,30/1440);
    assert.equal(report.downtime.multiDay,true);
    assert.equal(report.downtime.startDate,'2026-12-04');
    assert.equal(report.downtime.endDate,'2026-12-05');
    assert.match(await page.locator('#report-summary').textContent(),/0.0208 días/);
    await page.locator('[data-locale=en]').click();
    assert.match(await page.locator('#report-summary').textContent(),/0.0208 days/);
    assert.doesNotMatch(await page.locator('#report-summary').textContent(),/minutes|hours/);
    assert.equal(await page.locator('#report-json img').count(),0);
    const originalJson=await page.locator('#report-json').textContent();
    for (const [language,title,duration] of [['it',/Segnalazione pronta/,/giorni/],['es',/Informe listo/,/días/],['en',/Report ready/,/days/]]) {
      await page.locator(`[data-locale=${language}]`).click();
      assert.match(await page.locator('#confirmation-title').textContent(),title);
      assert.match(await page.locator('#report-summary').textContent(),duration);
      assert.equal(await page.locator('#report-json').textContent(),originalJson);
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    }
    await page.screenshot({path:resolve(evidence,`${viewport.name}-confirmation.png`),fullPage:true});
    assert.equal(await page.evaluate(()=>localStorage.length+sessionStorage.length),0);
    await page.locator('[data-locale=es]').click();
    await page.locator('#start-new').click();
    assert.equal(await page.locator('html').getAttribute('lang'),'es');
    for(const id of ['employee','machine','problem','component','part','start','end','start-date','end-date','description']) assert.equal(await page.locator(`#${id}`).inputValue(),'');
    for (const side of ['start','end']) {
      assert.equal(await page.locator(`#${side}-date`).isVisible(),false);
      assert.equal(await page.locator(`#${side}-add-date`).getAttribute('aria-expanded'),'false');
    }
    assert.equal(await page.locator('.line-button[aria-pressed="true"]').count(),0);
    assert.equal(await page.locator('#machine').isDisabled(),true);
    assert.equal(await page.locator('#part').isDisabled(),true);
    assert.equal(await page.locator('#report-json').textContent(),'');
    assert.match(await page.locator('#duration').textContent(),/—/);
    await page.locator('[data-locale=en]').click();
    // Check end-only fallback, same-day display and remove-date clearing after reset.
    await page.locator('#start').selectOption('08:00');
    await page.locator('#end').selectOption('09:00');
    await page.locator('#end-add-date').click();
    await page.locator('#end-date').fill('2026-12-04');
    assert.match(await page.locator('#duration').textContent(),/60 min.*1.00 hours/);
    await page.locator('#end-add-date').click();
    assert.equal(await page.locator('#end-date').inputValue(),'');
    assert.equal(await page.locator('#end-date').isVisible(),false);
    await page.reload();
    await page.locator('#report-form').waitFor({state:'visible'});
    assert.equal(await page.locator('#confirmation').isVisible(),false);
    assert.equal(await page.locator('#description').inputValue(),'');
    assert.equal(await page.locator('html').getAttribute('lang'),'en');
    assert.deepEqual(errors,[]);
    const allowed=['/','/css/styles.css','/js/static-app.js','/js/app.js','/js/i18n.js','/js/submission.js','/data/config.json'];
    assert.ok(requests.every(req=>req.method==='GET' && new URL(req.url).origin===base() && allowed.includes(new URL(req.url).pathname)),JSON.stringify(requests));
    results.push({viewport,checks:'PASS: three interface languages preserve English options, entered values and receipt JSON; localized errors/confirmations; English default and language-preserving reset; plain select, cascades, dates, no storage or submission network, no overflow, 44px controls',layout});
    await context.close();
  }
  await writeFile(resolve(evidence,'browser-results.json'),JSON.stringify({testedAt:new Date().toISOString(),browser:browser.version(),results},null,2)+'\n');
  console.log(`PASS: ${results.length} static viewport suites.`);
} finally {await browser?.close();await new Promise(done=>server.close(done));}
function base(){ return `http://127.0.0.1:${server.address().port}`; }
