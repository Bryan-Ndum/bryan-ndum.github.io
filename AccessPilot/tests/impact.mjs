import test from 'node:test'
import assert from 'node:assert/strict'
import {analyze,compare,example,search} from '../dist/impact.mjs'
import {join,draft} from '../server/monitor.mjs'
const clean=()=>example('clean')
test('historical job leads to two consumers even in a cycle',()=>{
 const d=clean();d.jobs[0].inputs=['archive-copy']
 const r=analyze(d)
 assert.equal(r.status,'Verified')
 assert.deepEqual(r.results[2].path,d.jobs.map(j=>j.workflow))
 assert.deepEqual(r.results[2].refs,['H0'])
})
test('ticket closure cannot resolve a late regrant',()=>{
 const r=analyze(example());assert.equal(r.status,'Failed')
 assert.equal(compare(analyze(clean()),r),'Reopened')
 assert.match(search(r,'Roster sync')[0],/G9/)
})
test('receipt required for each job',()=>{
 const r=analyze(example('pending'))
 assert.deepEqual(r.results.map(j=>j.status),['Verified','Incomplete','Verified'])
})
test('unknown dependency cannot silently disappear',()=>{
 const d=clean();d.jobs.shift();assert.equal(analyze(d).status,'Incomplete')
})
test('missing history is not an all clear',()=>{
 const d=clean();d.records=d.records.filter(e=>e.time>=d.cutoff)
 assert.equal(analyze(d).status,'Incomplete')
})
test('ambiguous duplicate rows rejected',()=>{
 const d=clean();d.records.push(d.records[0]);assert.throws(()=>analyze(d))
})
test('different transfers cannot be compared',()=>{
 const d=clean();d.ticket='OTHER';assert.throws(()=>compare(analyze(clean()),analyze(d)))
})
test('Entra matches both IDs and Jira matches key',()=>{
 const d={...clean(),userId:'u',groupId:'g'}
 const a={id:'01',activityDateTime:'2026-12-18T09:10:00.123Z',activityDisplayName:'Add member to group',result:'success',targetResources:[{type:'User',id:'u'},{type:'Group',id:'g'}]}
 const src={entra:{value:[a]},jira:{issues:[{key:d.ticket,fields:{status:{name:'Review'}}}]}}
 const r=analyze(join(d,src));assert.equal(r.status,'Failed');assert.equal(r.ticketStatus,'Review')
 d.userId='other';assert.equal(analyze(join(d,src)).status,'Verified')
 src.entra['@odata.nextLink']='next';assert.equal(analyze(join(d,src)).status,'Incomplete')
})
test('positive AD record takes precedence over inactive snapshot',()=>{
 const d={...clean(),account:'sam',group:'GL',adAt:clean().until}
 assert.equal(analyze(join(d,{ad:[{Account:'sam',Group:'GL',Status:'Direct member'}]})).status,'Failed')
})
test('model receives only reduced control summaries',async()=>{
 process.env.OPENAI_API_KEY='test'
 const note=await draft(analyze(example()),async(url,x)=>{
  assert.doesNotMatch(x.body,/EMP-0001|IAM-1042|Ledger|Roster|SVC-1502/)
  return {ok:true,json:async()=>({output:[{content:[{type:'output_text',text:'Review workflow 1'}]}]})}
 })
 assert.equal(note,'Review workflow 1')
})
