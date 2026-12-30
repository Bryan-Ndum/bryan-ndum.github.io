import test from 'node:test'
import assert from 'node:assert/strict'
import {bankModel} from '../dist/bank-risk.mjs'
import {assessRisk,traceRisk} from '../dist/risk.mjs'
const id='Demo 1'
test('distinguishes a regrant from an initial grant',()=>{
 const m=bankModel()
 assert.deepEqual(traceRisk(m.frames,id).map(e=>e.kind),['Baseline','Removed','Returned'])
 assert.deepEqual(traceRisk(m.frames,'Demo 8').map(e=>e.kind),['Baseline','Added'])
})
test('missing rows break continuity',()=>{
 const m=bankModel()
 m.frames[1].rows.shift()
 assert.deepEqual(traceRisk(m.frames,id).map(e=>e.kind),['Baseline','Gap','Baseline'])
})
test('does not invent history from one observation',()=>{
 const m=bankModel()
 assert.equal(traceRisk(m.frames.slice(-1),id).length,1)
})
test('compares distinct pairs without changing original evidence',()=>{
 const m=bankModel(), before=JSON.stringify(m)
 for(const [choice,pairs,loss] of [['keep',14,0],['role',10,0],['all',8,1]]){
  const r=assessRisk(m,id,choice)
  assert.equal(r.impacted[0].after,pairs)
  assert.equal(r.lost.length,loss)
  assert.equal(r.impacted[0].conflict,choice==='keep')
  assert.equal(r.returns.length,1)
 }
 assert.equal(before,JSON.stringify(m))
})
test('flags an unavailable approver and missing directory records',()=>{
 const m=bankModel()
 m.people[8].status='Unknown'
 const r=assessRisk(m,'Demo 8')
 assert.equal(r.impacted[0].after,0)
 assert.equal(r.unknown,1)
 assert.ok(r.blockers.some(x=>x.includes('independent')))
})
test('stale data and active logins require review',()=>{
 const m=bankModel()
 m.validUntil=1
 m.people[0].status='Active'
 assert.ok(assessRisk(m,id).blockers.some(x=>x.includes('Refresh')))
 assert.ok(assessRisk(m,id).blockers.some(x=>x.includes('active')))
})
test('a prior approval is linked only to the same identity and before the return',()=>{
 const m=bankModel()
 m.frames[2].stamp='2026-12-20T12:00:00Z'
 m.records=['2026-12-20T14:00:00Z','2026-12-19T14:00:00Z','2026-12-18T14:00:00Z'].map((stamp,i)=>({stamp,id:i+1,person:i===1?'Demo 2':id,verdict:'Approve removal'}))
 assert.equal(assessRisk(m,id).related[0].priorApproval,3)
})
test('invalid selections fail closed',()=>{
 assert.throws(()=>assessRisk(bankModel(),'Unknown'))
 assert.throws(()=>assessRisk(bankModel(),id,'apply'))
})
