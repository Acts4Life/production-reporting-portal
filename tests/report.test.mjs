import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { buildReport, calculateDowntime, submitReport } from '../js/submission.js';
const config = JSON.parse(await readFile(new URL('../data/config.json', import.meta.url)));
const values = {employeeId: 'demo-employee-01', lineId: 'line-01', machineId: 'demo-l01-m1', partId: 'DEMO-L01-M1-P1', problemId: 'mechanical', start: '08:00', end: '09:15', description: '  Fictional feeder adjustment.  '};

test('fictional configuration has 12 distinct lines and unique cascading IDs', () => {
  assert.equal(config.lines.length, 12);
  const ids = [];
  config.lines.forEach((line, i) => {
    assert.equal(line.name, `Line ${i + 1}`);
    ids.push(line.id);
    line.machines.forEach(machine => { ids.push(machine.id); machine.parts.forEach(part => ids.push(part.id)); });
  });
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(config.employees.every(item => item.id.startsWith('demo-')));
});
test('same-day, midnight, quarter hour and equal times have defined duration', () => {
  assert.deepEqual(calculateDowntime('08:00','09:15'), {durationMinutes:75, durationHours:1.25, crossesMidnight:false});
  assert.deepEqual(calculateDowntime('23:45','00:15'), {durationMinutes:30, durationHours:0.5, crossesMidnight:true});
  assert.equal(calculateDowntime('00:00','00:15').durationMinutes,15);
  assert.equal(calculateDowntime('08:00','08:00').durationMinutes,0);
  assert.equal(calculateDowntime('00:15','00:00').durationMinutes,1425);
});
test('all 9,216 supported time pairs calculate correctly', () => {
  const time = i => `${String(Math.floor(i/60)).padStart(2,'0')}:${String(i%60).padStart(2,'0')}`;
  for(let a=0;a<1440;a+=15) for(let b=0;b<1440;b+=15) assert.equal(calculateDowntime(time(a),time(b)).durationMinutes,(b-a+1440)%1440);
});
test('malformed and non-quarter-hour times are rejected', () => {
  for(const time of ['', '24:00', '12:07', '8:00', undefined, null]) assert.throws(() => calculateDowntime(time, '09:00'));
});
test('every required field is rejected when missing', () => {
  for(const key of Object.keys(values)) assert.throws(() => buildReport({...values,[key]:''},config),key);
  assert.throws(() => buildReport({...values,description:'   '},config));
  assert.throws(() => buildReport({...values,description:'x'.repeat(2001)},config));
});
test('mismatched line, machine and part cannot cross the submission boundary', () => {
  assert.throws(() => buildReport({...values,lineId:'line-02'},config));
  assert.throws(() => buildReport({...values,partId:'DEMO-L01-M2-P1'},config));
  assert.throws(() => buildReport({...values,employeeId:'unknown'},config));
  assert.throws(() => buildReport({...values,problemId:'unknown'},config));
});
test('standard JSON receipt is simulated, copied and contains normalized values', async () => {
  const report = buildReport(values,config), receipt = await submitReport(report);
  assert.equal(report.description,values.description.trim());
  assert.equal(report.mode,'local-demo');
  assert.match(report.reportId,/^[0-9a-f-]{36}$/);
  assert.ok(Number.isFinite(Date.parse(report.createdAt)));
  assert.deepEqual(report.downtime,{start:'08:00',end:'09:15',durationMinutes:75,durationHours:1.25,crossesMidnight:false});
  assert.equal(receipt.transport,'none');
  assert.equal(receipt.status,'simulated');
  assert.deepEqual(receipt.report,report);
  assert.notEqual(receipt.report,report);
  assert.deepEqual(JSON.parse(JSON.stringify(report)),report);
  await assert.rejects(submitReport({...report,mode:'production'}));
});
