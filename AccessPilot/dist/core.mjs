export const apps='Ledger|CRM|GitHub|People Hub|Policy Center|Risk Hub|Data Lake|Cloud Console|Lending Desk|Sales Hub|Campaigns|Contracts|Service Desk|Sentinel|Treasury|Workplace|Procurement|Analytics|Azure Lab|Service Catalog|Documents|Expense Hub|Project Desk|Fleet|Timekeeping|Reporting|Office|Records|Agreements|Insurance|Compliance Vault|Mail|Help Center|Payroll|Customer Portal|ERP|Knowledge Base|Warehouse|Archive|Planning|Billing|Fraud Desk|Mobile Admin|Audit Trail|Forecasting|Jira|SharePoint|Vault|Inventory|Training'.split('|')
export const groups=Array.from({length:200},(_,i)=>apps[i%50]+' '+['Approver','Editor','Reader','Observer'][Math.floor(i/50)])
const departments='Finance Operations Engineering People Compliance Risk Data Technology Lending Sales Marketing Legal Support Security Treasury'.split(' ')
const first='Maya Julian Sofia Noah Amara Liam Nora Oscar Ella James Ada Mateo Layla Ethan Leah Victor Zoe Isaac Lydia Adrian Mia Omar Ana Jonah Ayla Jay Grace Soren Hana Sophie Diego Lena Malik Anita Kim Ali Tessa Finn Bella Lucas Alice Priya Joel John Laura Daniel Remy Eric Eli Theo Ben Simon Iris Avery Taylor Fatima Amir'.split(' ')
const last='Chen Brooks Santos Kim Okafor Patel Nguyen Khan Reynolds Rivera Martin Hassan Laurent Moore Dixon Alvarez James Scott Edwards Cooper Wilson Diaz Johnson Wright Hill Lewis Wang Lee Campbell Kumar Singh Davis Wallace Anderson Evans Ali Moss Quinn Coleman Park Murphy Reed Shaw Young Harris Cruz King Tran Perry Gomez Smith Jordan'.split(' ')
export const rules={
 retained:['Retained access','Critical','Prior permission must end','Access is active without proof of a prior removal.','Check revocation and effective membership before attributing a regrant.'],
 restore:['Restored access','Critical','Finance access must end on transfer','An older roster restored the approval group after removal.','Reject stale writes and check downstream dependencies in the simulator.'],
 scope:['Excess scope','High','Reader only','Fulfillment provisioned Approver instead of Reader.','Replace the broader role and verify inherited paths.'],
 expiry:['Expired access','High','Read through Dec 16','Membership outlived its temporary grant.','Check the expiration job and remove the residual grant.'],
 leaver:['Leaver access','Critical','No access after exit','The exit event left active memberships.','Check account disablement and transfer dependencies before cleanup.'],
 owner:['Missing owner','High','Named service owner required','The registry cleared the owner while access remained.','Assign a verified owner and review the workload.'],
 delegation:['Expired mandate','Critical','Read through Dec 16','The agent retained access after its mandate expired.','Suspend the expired mandate and recheck authority at execution.']
}
export const people=Array.from({length:1625},(_,i)=>{
 const kind=i<1500?'Human':i<1600?'Service':'Agent',move=i<60&&i%5===0,d=move?1:i%15
 const id=['EMP','SVC','AGT'][i<1500?0:i<1600?1:2]+'-'+String(i+1).padStart(4,'0')
 const name=kind==='Human'?first[i%first.length]+' '+last[(i%first.length+Math.floor(i/first.length))%last.length]:kind==='Service'?'svc-'+apps[i%50].toLowerCase().replaceAll(' ','-')+'-'+(i-1499):apps[i%50]+' assistant'
 const events=[],p={id,i,name,kind,dept:departments[d],events,owner:kind==='Human'?null:101+i%15,asset:move?0:48+i%2,personal:i%4!==3,pending:i%3!==2}
 function ev(at,op,src,g,detail){events.push({time:'2026-'+at,op,src,g,detail:detail||groups[g],ref:id+'/'+(events.length+1)})}
 ev('09-01 08:00','Enroll','Registry',null,'Identity enrolled')
 ev('09-02 09:00','Approve','Jira',null,'Department baseline')
 ;[move?100:100+d,116+i%16,132+i%16,165+i%35].forEach((g,k)=>ev('09-03 09:0'+k,'Grant','Entra ID',g))
 ev('10-02 11:00','Use','Application',move?100:100+d)
 ev('11-12 14:00','Review','Governance',null,'Baseline confirmed')
 if(move){
 ev('12-01 09:00','Approve','Jira',0,'Payment approval until transfer')
 ev('12-01 09:10','Grant','Entra ID',0)
 ev('12-17 16:00','Use','Ledger',0)
 ev('12-18 09:00','Transfer','HR',0,'Finance to Operations')
 ev('12-18 09:00','Remove','Entra ID',100)
 ev('12-18 09:00','Grant','Entra ID',101)
 ev('12-18 09:01','Remove','Entra ID',0)
 ev('12-18 09:08','Grant','Roster sync',0,'Finance roster v1 restored Ledger Approver')
 ev('12-18 09:09','Queue','Agent',null,p.pending?'Pending payment under prior mandate':'No payment pending');events.at(-1).queued=p.pending
 ev('12-18 09:10','Dependency','Ledger',null,p.personal?'Reconciliation runs under employee identity':'Reconciliation uses service identity');events.at(-1).actor=p.personal?id:'SVC-1502'
 }else if(i<60&&i%5===1){
 ev('12-16 14:00','Approve','Jira',p.asset+100)
 ev('12-17 09:00','Grant','Fulfillment',p.asset)
 }else if(i<60&&i%5===2||i>=1600&&i<1605){
 ev('12-02 10:00','Approve','Jira',p.asset+100,'Year-end review through Dec 16')
 ev('12-03 10:00','Grant','Entra ID',p.asset+100)
 ev('12-16 17:00','Expiry','Governance',p.asset+100)
 }else if(i<60&&i%5===3)ev('12-17 17:00','Exit','HR',null,'Employment ended')
 else if(i>=1500&&i<1506){p.owner=null;ev('12-17 17:00','Detach','Registry',null,'Owner removed')}
 else for(let day=5;day<=18;day++){
 if(((i+311)*(day*78+1777)*127)%104729%101<[23,8,6,14,22,16,26,20,11,7,18,21,34,19][day-5])
 ev('12-'+String(day).padStart(2,'0')+' 10:30',i%4?'Use':'Review','Application',100+d)
 }
 return p
})
export function paths(p,end=p.events.length-1){
 const set=new Set(),out=[]
 for(const e of p.events.slice(0,end+1)){
 if(e.op==='Grant')set.add(e.g)
 if(e.op==='Remove')set.delete(e.g)
 }
 for(const id of set){
 let r=[id];out.push(r)
 while(r.at(-1)<100){r=[...r,r.at(-1)+50];out.push(r)}
 }
 return out
}
export function findings(p){
 const events=p.events,has=k=>events.some(e=>e.op===k),active=new Set(paths(p).map(r=>r.at(-1)))
 const found=new Set()
 const move=events.findLastIndex(e=>e.op==='Transfer')
 if(move>=0){
  const target=events[move].g
  const after=events.slice(move+1)
  const removed=after.findIndex(e=>e.op==='Remove'&&e.g===target)
  if(removed>=0&&after.slice(removed+1).some(e=>e.op==='Grant'&&e.g===target))found.add('restore')
  else if(active.has(target))found.add('retained')
 }
 if(has('Exit')&&active.size)found.add('leaver')
 if(has('Expiry')&&active.has(p.asset+100))found.add(p.kind==='Agent'?'delegation':'expiry')
 if(p.kind==='Service'&&p.owner===null&&active.size)found.add('owner')
 if(events.some(e=>e.op==='Approve'&&e.g===p.asset+100)&&active.has(p.asset))found.add('scope')
 return [...found]
}
export const issues=p=>findings(p)[0]
export function inputs(p){
 const i=p.events.findLastIndex(e=>e.op==='Transfer')
 if(i<0||!findings(p).includes('restore'))return null
 const events=p.events.slice(i+1),queue=events.findLast(e=>e.op==='Queue'),job=events.findLast(e=>e.op==='Dependency')
 if(typeof queue?.queued!=='boolean'||!job?.actor)return null
 return {pending:queue.queued,personal:job.actor===p.id}
}
export const cases=people.filter(p=>issues(p)).map((p,i)=>({p,id:'IAM-'+(1042+i),code:issues(p)}))
export const controls=['Reject older roster updates','Recheck agent authority at execution','Run reconciliation under a read-only service identity']
const perm=a=>a.length?a.flatMap(k=>perm(a.filter(v=>v!==k)).map(t=>[k,...t])):[[]]
export const orders=perm(['old','agent','job','new','cancel']),plans=[0,1,2,3,4,5,6,7]
export function run(order,m,person){
 const model=inputs(person)
 if(!model)return {safe:false,status:'Incomplete',log:['Missing transfer evidence']}
 return simulate(order,m,model)
}
function simulate(order,m,p){
 let fresh=!!(m&4),member=false,delegated=p.pending,restored=false,paid=false,failed=false
 const log=[]
 for(const k of order){
 let msg
 if(k==='old'){if(!fresh)member=restored=true;msg=fresh?'Older roster ignored':'Finance access restored'}
 if(k==='new'){fresh=true;member=false;msg='Current roster removes Finance access'}
 if(k==='cancel'){delegated=false;msg='Prior delegation revoked'}
 if(k==='agent'){paid=delegated&&!(m&2);msg=!p.pending?'No queued approval':paid?'Payment approved after transfer':'Agent blocked'}
 if(k==='job'){failed=p.personal&&!(m&1)&&!member;msg=failed?'Reconciliation failed':p.personal&&!(m&1)?'Job used restored grant':'Job used service identity'}
 log.push(msg)
 }
 const final=!member&&!delegated
 return {log,restored,paid,failed,final,safe:final&&!restored&&!paid&&!failed}
}
export function report(p,m){
 const model=inputs(p)
 if(!model)return {status:'Incomplete',safe:null,final:null,restored:null,paid:null,failed:null}
 const out={safe:0,final:0,restored:0,paid:0,failed:0}
 for(const o of orders){const r=simulate(o,m,model);for(const k in out)out[k]+=Number(r[k])}
 return out
}
// Multinomial Naive Bayes on synthetic analyst utterances.
const corpus={dependency:'automation dependency job depend need workflow reconciliation',cause:'broke explain why restored root cause problem happened source violation flagged return wrong',action:'fix next steps action recommend remediate resolve prevent remediation suggest',impact:'people privilege impact similar affected who else blast radius many others users related',history:'time history timeline when changes events recent evidence replay',peer:'compare peers unusual team department outlier teammate rare permissions'}
const words=s=>s.toLowerCase().match(/[a-z]+/g)||[]
const vocab=new Set(words(Object.values(corpus).join(' ')))
export function ask(p,q){
 const tokens=words(q).filter(w=>vocab.has(w))
 const scores=Object.entries(corpus).map(([k,s])=>[k,tokens.reduce((sum,w)=>sum+Math.log((1+words(s).filter(t=>t===w).length)/(vocab.size+words(s).length)),0)])
 const topic=tokens.length?scores.sort((a,b)=>b[1]-a[1])[0][0]:'unknown'
 const code=issues(p),rule=rules[code],refs=p.events.slice(-6)
 const peers=people.filter(a=>a!==p&&p.kind===a.kind&&p.dept===a.dept)
 const out=paths(p).filter(path=>peers.filter(a=>paths(a).some(b=>b.at(-1)===path.at(-1))).length<peers.length/10)
 return {topic,refs,answer:({dependency:p.events.findLast(e=>e.op==='Dependency')?.detail||'Missing workflow evidence.',cause:rule?.[3]||'No modeled issue.',action:rule?.[4]||'Review the evidence.',impact:code?cases.filter(t=>t.code===code&&t.p!==p).length+' other identities share this finding.':'No related case.',history:refs.map(e=>e.time+' '+e.op+' '+e.detail).join(' · '),peer:peers.length<5?'Too few peers.':out.length?'Held by fewer than 10% of '+peers.length+' peers in '+p.dept+': '+out.map(a=>groups[a.at(-1)]).join(', '):'No rare grant in the comparison group.',unknown:'Ask about the cause, fix, impact, history or peers.'})[topic]}
}
