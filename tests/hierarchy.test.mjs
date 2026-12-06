import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {validateConfig,buildReport,problemTypesForMachine,submitReport} from '../js/submission.js';

const config=JSON.parse(await readFile(new URL('../data/config.example.json',import.meta.url)));
const values={employeeId:'demo-employee-01',lineId:'line-01',machineId:'demo-l01-m1',problemId:'mechanical',componentId:'drive',partId:'DEMO-L01-M1-P1',start:'08:00',end:'09:15',description:' Fictional hierarchy test. '};
const copy=value=>structuredClone(value);

test('nested catalog validates every nonempty level, canonical problem types and scoped child IDs',()=>{
  const original=copy(config);
  assert.equal(validateConfig(config),config);
  assert.deepEqual(config,original);
  const locations=[c=>[c,'employees'],c=>[c,'lines'],c=>[c,'problems'],c=>[c.lines[0],'machines'],c=>[c.lines[0].machines[0],'problemTypes'],c=>[c.lines[0].machines[0].problemTypes[0],'components'],c=>[c.lines[0].machines[0].problemTypes[0].components[0],'parts']];
  for(const locate of locations){
    for(const bad of [[],null,{},'parts']){
      const c=copy(config),[parent,key]=locate(c);parent[key]=bad;
      assert.throws(()=>validateConfig(c));
    }
    const c=copy(config),[parent,key]=locate(c);parent[key].push(copy(parent[key][0]));
    assert.throws(()=>validateConfig(c));
  }
  const bad=copy(config);bad.lines[0].machines[0].problemTypes[0].name='Unmapped type';
  assert.throws(()=>validateConfig(bad));
  for(const count of [1,2,5]){
    const item=id=>({id,name:id});
    const c={schemaVersion:'2.0',employees:[item('e')],problems:Array.from({length:count},(_,i)=>item(`p${i}`)),lines:[{...item('l'),machines:Array.from({length:count},(_,m)=>({...item(`m${m}`),problemTypes:Array.from({length:count},(_,p)=>({...item(`p${p}`),components:Array.from({length:count},(_,c)=>({...item(`c${c}`),parts:Array.from({length:count},(_,n)=>item(`part${n}`))}))}))}))}]};
    assert.equal(validateConfig(c),c);
  }
});

test('report boundary requires the full machine/problem/component/part path',()=>{
  const report=buildReport(values,config);
  assert.equal(report.schemaVersion,'2.0');
  assert.deepEqual(report.component,{id:'drive',name:'Drive assembly'});
  assert.equal(report.downtime.durationMinutes,75);
  for(const componentId of ['',undefined,'sensors','feed']){
    assert.throws(()=>buildReport({...values,componentId},config));
  }
  for(const [key,value] of [['problemId','electrical'],['partId','demo-l01-m1-mechanical-feed-p1'],['machineId','demo-l02-m1'],['lineId','line-02']]){
    assert.throws(()=>buildReport({...values,[key]:value},config));
  }
  const machine=config.lines[0].machines[0];
  assert.equal(problemTypesForMachine(machine,config),machine.problemTypes);
  assert.deepEqual(problemTypesForMachine(undefined,config),[]);
});

test('repeated component and part IDs resolve within the selected parent, never by global lookup',()=>{
  const c=copy(config),machine=c.lines[0].machines[0],other=machine.problemTypes[1];
  other.components[0].id='drive';other.components[0].parts[0].id=values.partId;
  const report=buildReport({...values,problemId:other.id},c);
  assert.equal(report.component.name,other.components[0].name);
  assert.equal(report.part.name,other.components[0].parts[0].name);
});

test('schema 2 static receipt carries component data without a network or storage dependency',async()=>{
  const report=buildReport({...values,description:'<img src=x onerror=alert(1)>'},config);
  const receipt=await submitReport(report);
  assert.equal(receipt.transport,'none');
  assert.deepEqual(receipt.report.component,report.component);
  assert.equal(receipt.report.description,'<img src=x onerror=alert(1)>');
});

test('an existing flat config supports the new form through an explicit General component',async()=>{
  const old=JSON.parse(await readFile(new URL('./fixtures/config.legacy.json',import.meta.url)));
  const machine=old.lines[0].machines[0];
  assert.equal(problemTypesForMachine(machine,old)[0].components[0].id,'general');
  const record=buildReport({...values,componentId:'general'},old);
  assert.equal(record.schemaVersion,'2.0');
  assert.deepEqual(record.component,{id:'general',name:'General'});
  assert.throws(()=>buildReport({...values,componentId:'drive'},old));
});
