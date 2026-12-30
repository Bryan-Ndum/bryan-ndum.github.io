import {test} from 'node:test'
import assert from 'node:assert/strict'
import {bankModel} from '../dist/bank-risk.mjs'
import {resiliencePlan,outageModel,runTwin} from '../dist/twin.mjs'
test('matches direct replay for every single and double absence across 32 staffing patterns',()=>{
 for(let mask=0;mask<32;mask++){
  const m=bankModel()
  m.people=[1,2,3,4,5].map((k,i)=>({...m.people[k],actual:mask&(1<<i)?m.people[k].actual:[]}))
  const r=outageModel(m,m.people)
  const counts=m.pairs.map(()=>[0,0])
  for(let i=0;i<m.people.length;i++)for(let j=i;j<m.people.length;j++){
   const changes=[...new Set([i,j])].map(k=>({id:m.people[k].id,role:null}))
   runTwin(m,changes).cleaned.at(-1).processes.forEach((p,k)=>{if(!p.eligible)counts[k][changes.length-1]++})
  }
  assert.deepEqual(r.rows.map(x=>[x.single,x.doubles]),counts)
 }
})
test('prioritizes operational recovery and retains history',()=>{
 const r=resiliencePlan(bankModel())
 assert.equal(r.candidates[0].name,'Imani Lin')
 assert.deepEqual([r.before.scenarios,r.before.failures,r.after.failures,r.points],[55,20,12,50])
 assert.deepEqual(r.after.rows[1].dependencies,['Demo 9'])
 assert.deepEqual(r.candidates.map(c=>c.evidence[0].kind),['Added','Returned'])
 assert.deepEqual(r.candidates.map(c=>c.end.score),[5,20])
})
test('combined preview and reset are independent and leave observations unchanged',()=>{
 const m=bankModel(),original=structuredClone(m)
 const r=resiliencePlan(m,['Demo 1','Demo 8'])
 assert.equal(r.points,100)
 assert.equal(r.prevented,8)
 assert.equal(resiliencePlan(m,[]).prevented,0)
 assert.deepEqual(original,m)
})
test('rejects unknown and duplicated proposals',()=>{
 for(const ids of [['Demo 2'],['Demo 1','Demo 1'],['bogus']])assert.throws(()=>resiliencePlan(bankModel(),ids))
})
test('expired, missing, changed or enabled evidence pauses previews',()=>{
 for(const change of [m=>m.validUntil=0,m=>m.fresh=false,m=>m.frames.at(-1).rows.pop(),m=>m.people[2].status='Enabled',m=>m.people[2].status='Unknown',m=>m.people[2].actual=[]]){
  const m=bankModel()
  change(m)
  const r=resiliencePlan(m,['Demo 8'])
  assert.ok(r.warnings.length)
  assert.deepEqual(r.selected,[])
  assert.deepEqual(r.before,r.after)
 }
})
test('unmapped access requires owner review',()=>{
 const m=bankModel()
 delete m.apps['loan-release']
 assert.deepEqual(resiliencePlan(m).selected,['Demo 1'])
 assert.throws(()=>resiliencePlan(m,['Demo 8']))
})
