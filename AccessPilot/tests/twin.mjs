import test from 'node:test'
import assert from 'node:assert/strict'
import {runTwin,twinPlan} from '../dist/twin.mjs'
import {bankModel} from '../dist/bank-risk.mjs'
const m=bankModel(), late=twinPlan(m,'late'), early=twinPlan(m,'early')
test('extra permission masks a temporary staffing gap',()=>{
 const r=runTwin(m,late)
 assert.deepEqual(r.cleaned.map(x=>[x.processes[0].raw,x.processes[0].eligible]),[[9,4],[4,0],[7,3]])
 assert.deepEqual(r.gaps,[{step:2,until:3,process:'wire-create'}])
 assert.ok(r.cleaned.every(x=>x.processes[1].eligible===1))
})
test('handoff order matters even with the same final staff',()=>{
 const r=runTwin(m,early)
 assert.deepEqual(r.gaps,[])
 assert.deepEqual(r.cleaned.map(x=>x.processes[0].eligible),[9,6,3])
 assert.deepEqual(r.cleaned.at(-1),runTwin(m,late).cleaned.at(-1))
})
test('two exits leave an unresolved gap',()=>assert.equal(runTwin(m,twinPlan(m,'exit')).gaps[0].until,null))
test('lingering access disqualifies replacement and leaves departed accounts assigned',()=>{
 const r=runTwin(m,early)
 assert.equal(r.overlap.at(-1).processes[0].eligible,0)
 assert.equal(r.overlap.at(-1).retained.length,2)
 assert.deepEqual(r.cleaned.at(-1).retained,[])
})
test('replays leave inputs intact',()=>{
 const snapshot=JSON.stringify([m,late])
 runTwin(m,late)
 assert.equal(JSON.stringify([m,late]),snapshot)
 assert.equal(runTwin(m,[]).before.processes[0].eligible,8)
})
test('reject duplicate steps, fictitious IDs and invalid roles',()=>{
 for(const seq of [[late[0],late[0]],[{id:'?',role:null}],[{...late[0],role:'?'}]])assert.throws(()=>runTwin(m,seq))
})
test('warn about expired, missing and enabled records',()=>{
 const copy=structuredClone(m)
 copy.validUntil=1
 copy.people[0].status='Unknown'
 copy.people[1].status='Enabled'
 assert.equal(runTwin(copy,[]).warnings.length,3)
 assert.throws(()=>runTwin(copy,[{id:copy.people[0].id,role:null}]))
})
