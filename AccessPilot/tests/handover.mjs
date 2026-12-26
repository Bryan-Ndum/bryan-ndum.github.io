import test from 'node:test'
import assert from 'node:assert/strict'
import {sample,verify} from '../dist/verify.mjs'
import {people,findings,report,issues} from '../dist/core.mjs'
test('history is required and overrides stale flags',()=>{
 const p=people[0]
 assert.equal(report({...p,events:[]},0).status,'Incomplete')
 assert.equal(report({...p,events:p.events.filter(e=>e.op!=='Dependency')},0).status,'Incomplete')
 assert.deepEqual(report({...p,pending:false,personal:false},0),report(p,0))
})
test('retained, regranted and concurrent exit',()=>{
 const p=people[0]
 const events=p.events.filter(e=>!(e.op==='Remove'&&e.g===0)&&e.src!=='Roster sync')
 assert.equal(issues({...p,events}),'retained')
 const other=p.events.map(e=>e.g===0?{...e,g:9}:e)
 assert.equal(issues({...p,events:other}),'restore')
 assert.ok(findings({...p,events:[...other,{op:'Exit'}]}).includes('leaver'))
})
const rec=(d,t)=>d.events.find(e=>e.type===t)
for(const [i,flow] of ['Ledger reconciliation','Payroll export','Inventory refresh'].entries()){
 const base=()=>sample('EMP-'+(10+i),'fixed',flow)
 for(const [expected,changes] of Object.entries({
 Verified:[
 d=>{},d=>d.events.reverse(),d=>{d.expectedOutput=rec(d,'receipt').output='new-batch'},...(i===1?[d=>{d.authorizedActor=rec(d,'run').actor='SVC-1504'}]:[])],
 Failed:[
 d=>{rec(d,'run').actor=d.subject},d=>{rec(d,'effective').active=true},d=>{rec(d,'receipt').output='wrong'},
 ...[i===0?d=>{rec(d,'delegation').active=true}:null].filter(Boolean)],
 Incomplete:[d=>{d.historyComplete=false},d=>{delete rec(d,'run').actor},d=>{rec(d,'receipt').run='unrelated'},...(i===2?[d=>{d.runsComplete=false}]:[])]
 })){
 changes.forEach((change,n)=>test(flow+' '+expected+' '+n,()=>{
  const d=base();change(d);assert.equal(verify(d).status,expected)
 }))
 }
}
test('verdict distinguishes all three cases with overlapping failures',()=>{
 const result=verify(sample())
 assert.equal(result.status,'Failed')
 assert.equal(result.checks.filter(c=>c.status==='Failed').length,3)
 assert.equal(verify(sample('x','missing')).status,'Incomplete')
 assert.equal(verify(sample('x','fixed')).status,'Verified')
})
test('missing, duplicate, malformed and mismatched evidence never passes',()=>{
 for(const edit of [d=>{d.events=[]},d=>d.events.push(d.events[0]),d=>{d.events[0].subject='other'},
 d=>{rec(d,'receipt').source=rec(d,'run').source},d=>{rec(d,'effective').time=d.cutoff},d=>{d.runsComplete=false},
 d=>{d.events[0].time='not-a-date'},d=>{d.events[0].permission='wrong'},d=>{d.events.pop()}]){
 const d=sample('x','fixed');edit(d);assert.equal(verify(d).status,'Incomplete')
 }
})
test('failed workflow with missing receipt is still a failure',()=>{
 const d=sample('x','missing');rec(d,'run').success=false;assert.equal(verify(d).status,'Failed')
})
