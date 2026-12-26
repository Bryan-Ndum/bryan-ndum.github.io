import test from 'node:test'
import assert from 'node:assert/strict'
import {example,analyze} from '../dist/impact.mjs'
import {attach,demoIGA} from '../dist/iga.mjs'
import {join} from '../server/monitor.mjs'
import {investigate} from '../dist/investigate.mjs'
const plan=()=>demoIGA(example('clean'),'clear')
test('unconfigured runs still work and configured runs need evidence',()=>{
 assert.equal(analyze(example('clean')).status,'Verified')
 const d=plan();delete d.igaHistory
 assert.equal(analyze(d).status,'Incomplete')
})
test('membership alone blocks signoff without changing application status',()=>{
 const r=analyze(demoIGA(example('clean'),'conflict'))
 assert.equal(r.status,'Failed');assert.equal(r.operational,'Verified')
 assert.match(investigate(r,'IGA status').join(' '),/indirect.*MP-1042/)
})
test('removal claim cannot override directory evidence',()=>{
 const d=demoIGA(example('reopened'),'clear')
 Object.assign(d.igaHistory[0],{decision:'approved-removal',provisioning:'removed'})
 assert.equal(analyze(d).status,'Failed')
})
test('normalized provider snapshots correlate only to the requested scope',()=>{
 const d=plan(),s=d.igaHistory.pop();s.provider=d.iga.provider='Example'
 assert.equal(analyze(join(d,{iga:s})).status,'Verified')
 for(const k of ['ticket','subject','permission','identityId','entitlementId','provider','decision','membership','provisioning','time'])assert.throws(()=>attach(d,{...s,[k]:'bad'}))
 assert.throws(()=>attach(d,{...s,profile:'extra'}))
})
test('stale, future, pending and unknown records cannot clear the check',()=>{
 for(const patch of [{time:'2026-12-18T09:59:59Z'},{time:'2026-12-18T10:05:01Z'},{decision:'pending'},{membership:'unknown'},{provisioning:'pending'}]){
  const d=plan();Object.assign(d.igaHistory[0],patch)
  assert.equal(analyze(d).status,'Incomplete')
 }
})
test('later records retained in order, duplicate IDs rejected',()=>{
 const d=plan(),s=d.igaHistory[0]
 assert.throws(()=>attach(d,s))
 const late=attach(d,{...s,id:'MP-2',time:'2026-12-18T10:01:00Z',provisioning:'failed'})
 assert.equal(analyze(late).status,'Failed');assert.equal(d.igaHistory.length,1)
})
