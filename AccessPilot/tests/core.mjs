import test from 'node:test'
import assert from 'node:assert/strict'
import {people,orders,run,plans,paths,issues,ask,apps,groups} from '../dist/core.mjs'
test('population and chronology',()=>{
 assert.deepEqual(['Human','Service','Agent'].map(k=>people.filter(p=>p.kind===k).length),[1500,100,25])
 assert.equal(new Set(people.map(p=>p.id)).size,1625)
 assert.equal(apps.length,50);assert.equal(groups.length,200)
 assert.ok(people.reduce((s,p)=>s+p.events.length,0)>10000)
 for(const p of people)assert.ok(p.events.every((e,i)=>!i||e.time>=p.events[i-1].time))
})
test('transfer, inheritance and cases',()=>{
 let p=people[0],i=p.events.findIndex(e=>e.op==='Remove'&&e.g===0)
 assert.ok(i>0&&!paths(p,i).some(r=>r.includes(0)))
 assert.ok(paths(p).some(r=>r.length===3))
 assert.equal(new Set(people.map(issues).filter(Boolean)).size,6)
 assert.equal(issues(people[1200]),undefined)
})
test('960 independent schedule comparisons',()=>{
 assert.equal(new Set(orders.map(o=>o.join())).size,120)
 assert.deepEqual(plans.map(m=>orders.filter(o=>{
 const [s,c,a,d,j]=['old','new','agent','cancel','job'].map(k=>o.indexOf(k)),r=run(o,m,people[0])
 assert.equal(r.restored,!(m&4)&&s<c)
 assert.equal(r.paid,!(m&2)&&a<d)
 assert.equal(r.failed,!((m&1)||(!(m&4)&&s<j&&j<c)))
 assert.ok(r.final);return r.safe
 }).length),[0,30,0,60,0,60,0,120])
})
test('question routing and evidence boundaries',()=>{
 for(const [question,topic] of Object.entries({'why did my grants change':'cause','help me fix this':'action','list related cases':'impact','show event timeline':'history','compare team':'peer','hello':'unknown'})){
 const result=ask(people[0],question)
 assert.equal(result.topic,topic)
 assert.ok(result.refs.every(e=>people[0].events.includes(e)))
 }
})
test('all transfers converge under the three controls',()=>{
 const group=people.filter(p=>issues(p)==='restore')
 assert.equal(group.length,12)
 for(const p of group)for(const order of orders)assert.equal(run(order,7,p).safe,true)
})
test('all identity references resolve and names are distinct',()=>{
 assert.equal(new Set(people.map(p=>p.name)).size,people.length)
 for(const p of people){
 if(p.owner!=null)assert.equal(people[p.owner].kind,'Human')
 for(const path of paths(p))assert.ok(path.every(g=>groups[g]))
 }
})
