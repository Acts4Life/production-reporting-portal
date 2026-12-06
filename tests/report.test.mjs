import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { buildReport, calculateDowntime, submitReport, validateConfig } from '../js/submission.js';
const config = JSON.parse(await readFile(new URL('./fixtures/config.legacy.json', import.meta.url)));
const values = {employeeId: 'demo-employee-01', lineId: 'line-01', machineId: 'demo-l01-m1', partId: 'DEMO-L01-M1-P1', problemId: 'mechanical', start: '08:00', end: '09:15', description: '  Fictional feeder adjustment.  '};
const clone = value => structuredClone(value);
const item = (id, name = id) => ({id, name});
function arbitraryConfig(size) {
  return {schemaVersion:'1.0', employees:Array.from({length:size},(_,i)=>item(`e${i}`)), problems:Array.from({length:size},(_,i)=>item(i ? `p${i}` : 'p')),
    lines:Array.from({length:size},(_,i)=>({...item(`l${i}`),machines:Array.from({length:size},(_,j)=>({...item(j ? `m${j}` : 'shared-machine'),parts:Array.from({length:size},(_,k)=>item(k ? `part${k}` : 'shared-part'))}))}))};
}

test('example and arbitrary nonempty cardinalities validate without mutation; scoped child IDs may repeat', () => {
  const before = clone(config);
  assert.equal(validateConfig(config), config);
  assert.deepEqual(config,before);
  for (const size of [1, 2, 7, 19]) {
    const c=arbitraryConfig(size);
    c.lines[0].machines.push({...item('other-machine'),parts:[item('shared-part')]});
    assert.equal(validateConfig(c),c);
    const r = buildReport({...values, employeeId:c.employees.at(-1).id,lineId:c.lines.at(-1).id,machineId:'shared-machine',partId:'shared-part',problemId:'p'},c);
    assert.equal(r.line.id,c.lines.at(-1).id);
  }
});
test('configuration rejects malformed structure and IDs/names at every level', () => {
  for (const bad of [null, [], {}, 'config', {...config,schemaVersion:1}, {...config,schemaVersion:'2.0'}]) assert.throws(()=>validateConfig(bad));
  const collections = [c=>[c,'employees'],c=>[c,'lines'],c=>[c,'problems'],c=>[c.lines[0],'machines'],c=>[c.lines[0].machines[0],'parts']];
  for (const locate of collections) {
    for (const bad of [undefined,null,{},'items',[],[null],[[]],[{}]]) {
      const c=clone(config), [parent,key]=locate(c); parent[key]=bad;
      assert.throws(()=>validateConfig(c));
      assert.throws(()=>buildReport(values,c));
    }
    for (const key of ['id','name']) for (const bad of ['', '  ', null, 1, {}, undefined]) {
      const c=clone(config),[parent,field]=locate(c); parent[field][0][key]=bad; assert.throws(()=>validateConfig(c));
    }
    const c=clone(config),[parent,key]=locate(c); parent[key].push(clone(parent[key][0]));
    assert.throws(()=>validateConfig(c), /Duplicate/);
  }
});
test('every supported undated quarter-hour pair retains wrap/equal behavior and all duration fields', () => {
  const time = i => `${String(Math.floor(i/60)).padStart(2,'0')}:${String(i%60).padStart(2,'0')}`;
  for(let a=0;a<1440;a+=15) for(let b=0;b<1440;b+=15) {
    const minutes=(b-a+1440)%1440;
    assert.deepEqual(calculateDowntime(time(a),time(b)),{durationMinutes:minutes,durationHours:minutes/60,durationDays:minutes/1440,crossesMidnight:b<a,multiDay:false});
  }
});
test('malformed and non-quarter-hour times are rejected on either side', () => {
  for(const time of ['', '24:00', '12:07', '8:00', '09:00\n', undefined, null, 800]) {
    assert.throws(() => calculateDowntime(time, '09:00'));
    assert.throws(() => calculateDowntime('09:00',time));
  }
});
test('dated civil arithmetic handles month/year/leap/century/DST boundaries, including years below 100', () => {
  const cases = [
    ['23:45','00:15','2026-12-04','2026-12-05',30],
    ['08:00','09:15','2026-12-04','2026-12-06',2955],
    ['00:00','00:00','2024-02-28','2024-03-01',2880],
    ['00:00','00:00','2025-02-28','2025-03-01',1440],
    ['00:00','00:00','2000-02-28','2000-03-01',2880],
    ['00:00','00:00','1900-02-28','1900-03-01',1440],
    ['23:45','00:00','2026-12-31','2027-01-01',15],
    ['00:00','00:00','2026-03-08','2026-03-09',1440],
    ['00:00','00:00','2026-11-01','2026-11-02',1440],
    ['00:00','00:00','0099-12-31','0100-01-01',1440],
    ['00:00','00:15','0001-01-01','0001-01-01',15],
    ['23:30','23:45','9999-12-31','9999-12-31',15]
  ];
  for (const [start,end,first,last,minutes] of cases) assert.deepEqual(calculateDowntime(start,end,first,last),{
    durationMinutes:minutes,durationHours:minutes/60,durationDays:minutes/1440,crossesMidnight:first!==last,multiDay:first!==last});
});
test('same-day nonnegative times and single-side fallback preserve optional values', () => {
  for (const [first,last] of [['2026-12-04','2026-12-04'],['2026-12-04',''],['','2026-12-04']]) {
    assert.deepEqual(calculateDowntime('08:00','09:15',first,last),calculateDowntime('08:00','09:15'));
    assert.equal(calculateDowntime('08:00','08:00',first,last).durationMinutes,0);
    assert.throws(()=>calculateDowntime('23:45','00:15',first,last),/before/);
    const r=buildReport({...values,startDate:first,endDate:last},config);
    assert.equal(r.downtime.startDate,first); assert.equal(r.downtime.endDate,last);
  }
  assert.throws(()=>calculateDowntime('00:00','23:45','2026-12-05','2026-12-04'),/before/);
});
test('empty optional dates differ from malformed or impossible dates', () => {
  for(const date of [null,0,false,[],{},' ','2026-2-04','26-12-04','2026-12-04\n','2026-12-04T00:00:00Z','2026-00-01','2026-13-01','2026-01-00','2026-04-31','2025-02-29','1900-02-29','0000-01-01','10000-01-01']) {
    assert.throws(()=>calculateDowntime('08:00','09:00',date,''));
    assert.throws(()=>calculateDowntime('08:00','09:00','',date));
    assert.throws(()=>buildReport({...values,startDate:date},config));
  }
  assert.deepEqual(calculateDowntime('08:00','09:00',undefined,undefined),calculateDowntime('08:00','09:00','',''));
});
test('report boundary checks every selection and parent relationship; trims and bounds description', () => {
  for (const key of Object.keys(values)) {
    assert.throws(()=>buildReport({...values,[key]:''},config),key);
    if(key.endsWith('Id')) assert.throws(()=>buildReport({...values,[key]:'unknown'},config),key);
  }
  assert.throws(()=>buildReport({...values,lineId:'line-02'},config));
  assert.throws(()=>buildReport({...values,partId:'DEMO-L01-M2-P1'},config));
  assert.throws(()=>buildReport({...values,description:'   '},config));
  assert.throws(()=>buildReport({...values,description:'x'.repeat(2001)},config));
  assert.equal(buildReport({...values,description:' '+ 'x'.repeat(2000)+' '},config).description.length,2000);
  assert.equal(buildReport(values,config).description,values.description.trim());
});
test('local receipt preserves text/JSON and report identity without network, storage, mutation or mode switch', async () => {
  const originals = Object.fromEntries(['fetch','localStorage','sessionStorage','indexedDB'].map(key=>[key,Object.getOwnPropertyDescriptor(globalThis,key)]));
  try {
    for (const key of Object.keys(originals)) Object.defineProperty(globalThis,key,{configurable:true,get(){throw new Error(`Unexpected ${key} access`);}});
    const markup='<img src=x onerror=alert(1)> & <script>alert(1)</script>';
    const r=buildReport({...values,description:markup}, {...config,submissionMode:'server-pilot'}), before=clone(r);
    const receipt=await submitReport(r);
    assert.equal(r.mode,'local-demo'); assert.equal(r.description,markup);
    assert.match(r.reportId,/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    assert.ok(Number.isFinite(Date.parse(r.createdAt)));
    assert.deepEqual(r,before); assert.deepEqual(receipt,{status:'simulated',transport:'none',report:r});
    assert.notEqual(receipt.report,r); assert.notEqual(receipt.report.downtime,r.downtime);
    assert.deepEqual(JSON.parse(JSON.stringify(r)),r);
    assert.notEqual(buildReport(values,config).reportId,r.reportId);
    await assert.rejects(submitReport({...r,mode:'server-pilot'}));
  } finally {
    for (const [key,descriptor] of Object.entries(originals)) {
      if (descriptor) Object.defineProperty(globalThis,key,descriptor); else delete globalThis[key];
    }
  }
});
