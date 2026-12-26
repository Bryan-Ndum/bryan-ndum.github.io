import {governance} from './iga.mjs'
import {sample,verify} from './verify.mjs'
const valid=x=>typeof x==='string'&&x.length>0&&x.length<=160&&x.trim()===x
const time=x=>valid(x)&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString()===x.replace('Z','.000Z')
function need(x){if(!x)throw Error('Invalid or ambiguous change evidence')}
export function example(mode='reopened'){
 const {subject,permission,cutoff,until,events}=sample('EMP-0001','fixed')
 const jobs=[['Ledger reconciliation','SVC-1502','batch-042',[]],['Settlement report','SVC-1520','daily-report',['batch-042']],['Archive','SVC-1521','archive-copy',['daily-report']]].map(([workflow,authorizedActor,expectedOutput,inputs])=>({workflow,authorizedActor,expectedOutput,inputs}))
 const records=events.filter(e=>e.permission)
 for(const [i,j] of jobs.entries()){
  const base={subject,workflow:j.workflow}
  records.push({...base,id:'H'+i,time:'2026-12-17T09:20:00Z',type:'run',source:'Scheduler',actor:i?j.authorizedActor:subject,success:true})
  for(const e of events.filter(e=>e.workflow)){
   const r={...e,...base,id:e.id+i}
   if(e.type==='run')r.actor=j.authorizedActor
   if(e.type==='receipt'){r.run='R1'+i;r.output=j.expectedOutput}
   if(i)r.time=r.time.replace('09:2','09:'+(2+i))
   if(!(mode==='pending'&&i===1&&e.type==='receipt'))records.push(r)
  }
 }
 if(mode==='reopened')records.push({subject,permission,id:'G9',source:'Roster sync',type:'grant',time:'2026-12-18T09:52:00Z'})
 return {version:3,subject,permission,cutoff,until,ticket:'IAM-1042',ticketStatus:'Done',historyComplete:true,runsComplete:true,jobs,records}
}
export function analyze(d){
 need(d?.version===3&&[d.subject,d.permission,d.ticket].every(valid)&&time(d.cutoff)&&time(d.until)&&d.cutoff<d.until)
 need(Array.isArray(d.jobs)&&d.jobs.length&&d.jobs.length<=100&&Array.isArray(d.records)&&d.records.length<=5000)
 const jobs=new Map()
 for(const j of d.jobs){
  need(j&&[j.workflow,j.authorizedActor,j.expectedOutput].every(valid)&&j.authorizedActor!==d.subject&&!jobs.has(j.workflow)&&Array.isArray(j.inputs)&&j.inputs.every(valid))
  jobs.set(j.workflow,j)
 }
 const ids=new Set(),direct=new Map(),gaps=[],rows=[]
 for(const e of d.records){
  need(e&&[e.id,e.source,e.subject].every(valid)&&time(e.time)&&!ids.has(e.id));ids.add(e.id)
  const access=['grant','remove','effective'].includes(e.type)
  need(access?valid(e.permission):['delegation','receipt','run'].includes(e.type)&&valid(e.workflow))
  if(e.time>d.until)continue
  if(e.type==='run'&&e.time<d.cutoff&&e.actor===d.subject){
   if(!direct.has(e.workflow))direct.set(e.workflow,[])
   direct.get(e.workflow).push(e.id)
  }
  if(e.subject!==d.subject){
   if(e.type==='run'&&e.actor===d.subject&&e.time>=d.cutoff)gaps.push('Review execution in another scope '+e.id)
   continue
  }
  if(access&&e.permission!==d.permission)continue
  if(!access&&!jobs.has(e.workflow))gaps.push('Unmapped workflow '+e.workflow+' · '+e.id)
  rows.push(e)
 }
 const paths=new Map()
 for(const [name,refs] of direct){
  if(!jobs.has(name))gaps.push('No handover plan for '+name+' · '+refs.join(', '))
  paths.set(name,[name])
 }
 const queue=[...paths.keys()]
 for(const name of queue){
  const parent=jobs.get(name)
  if(!parent)continue
  for(const j of jobs.values())if(j.inputs.includes(parent.expectedOutput)&&!paths.has(j.workflow)){
   paths.set(j.workflow,[...paths.get(name),j.workflow]);queue.push(j.workflow)
  }
 }
 if(!direct.size)gaps.push('No prior runs identified for this account. Check scheduler coverage.')
 const results=d.jobs.map(j=>{
  const events=rows.filter(e=>e.time>=d.cutoff&&(e.permission===d.permission&&['grant','remove','effective'].includes(e.type)||e.workflow===j.workflow&&!['grant','remove','effective'].includes(e.type)))
  const v=verify({version:1,subject:d.subject,permission:d.permission,cutoff:d.cutoff,until:d.until,historyComplete:d.historyComplete,runsComplete:d.runsComplete,workflow:j.workflow,authorizedActor:j.authorizedActor,expectedOutput:j.expectedOutput,events})
  return {workflow:j.workflow,path:paths.get(j.workflow)||[],refs:direct.get(paths.get(j.workflow)?.[0])||[],...v}
 })
 const operational=results.some(r=>r.status==='Failed')?'Failed':gaps.length||results.some(r=>r.status!=='Verified')?'Incomplete':'Verified'
 const iga=governance(d)
 const status=[operational,iga?.status].includes('Failed')?'Failed':[operational,iga?.status].includes('Incomplete')?'Incomplete':'Verified'
 return {operational,governance:iga,subject:d.subject,permission:d.permission,ticket:d.ticket,ticketStatus:valid(d.ticketStatus)?d.ticketStatus:'Unknown',cutoff:d.cutoff,until:d.until,status,results,gaps:[...new Set(gaps)],records:rows.sort((a,b)=>a.time.localeCompare(b.time))}
}
export function compare(prev,next){
 if(!prev)return 'First observation'
 need(['subject','permission','ticket','cutoff'].every(k=>prev[k]===next[k])&&prev.until<=next.until)
 if(prev.status==='Verified'&&next.status!=='Verified')return 'Reopened'
 return prev.status===next.status?'Unchanged':prev.status+' → '+next.status
}
// Local term-frequency / inverse-document-frequency retrieval over recorded findings.
export function search(report,query){
 const docs=[...(report.governance?.history||[]).map(s=>Object.values(s).join(' ')),...report.gaps,...report.results.flatMap(r=>[r.path.join(' → ')+' '+r.refs.join(' '),...r.checks.map(c=>[r.workflow,c.label,c.status,c.detail,...c.refs].join(' '))]),...report.records.map(e=>[e.id,e.time,e.type,e.source,e.workflow,e.actor,e.output].join(' '))]
 const tokens=s=>s.toLowerCase().match(/[\p{L}\p{N}-]+/gu)||[]
 const words=[...new Set(tokens(query))],sets=docs.map(d=>new Set(tokens(d)))
 const weights=words.map(w=>Math.log(1+docs.length/(1+sets.filter(s=>s.has(w)).length)))
 return docs.map((doc,i)=>({doc,score:words.reduce((n,w,k)=>n+(sets[i].has(w)?weights[k]:0),0)})).filter(r=>r.score).sort((a,b)=>b.score-a.score).slice(0,6).map(x=>x.doc)
}
