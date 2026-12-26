// Bounded, observational verification. No fixture identity or service name is trusted implicitly.
const text=v=>typeof v==='string'&&v.trim()===v&&v.length>0&&v.length<=160
const timestamp=s=>text(s)&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString()===s.replace('Z','.000Z')
export function verify(pack){
 const checks=[]
 const add=(label,status,detail,refs=[])=>checks.push({label,status,detail,refs:refs.map(x=>x.id)})
 const finish=()=>({status:checks.some(x=>x.status==='Failed')?'Failed':checks.some(x=>x.status==='Incomplete')?'Incomplete':'Verified',checks})
 const invalid=reason=>{add('Evidence format','Incomplete',reason);return finish()}
 if(!pack||pack.version!==1||!['subject','permission','workflow','authorizedActor','expectedOutput'].every(k=>text(pack[k]))||
 pack.subject===pack.authorizedActor||!timestamp(pack.cutoff)||!timestamp(pack.until)||pack.until<=pack.cutoff)
 return invalid('Provide a complete contract with distinct identities and a valid UTC interval.')
 const events=pack.events
 if(!Array.isArray(events)||events.length>1000||events.some(e=>!e||!text(e.id)||!timestamp(e.time)||!text(e.source)||!['remove','grant','effective','delegation','run','receipt'].includes(e.type))||new Set(events.map(e=>e.id)).size!==events.length)
 return invalid('Use up to 1,000 supported records, each with a unique ID, source and UTC timestamp.')
 if(events.some(e=>e.subject!==pack.subject||(['remove','grant','effective'].includes(e.type)&&e.permission!==pack.permission)||(['run','receipt','delegation'].includes(e.type)&&e.workflow!==pack.workflow)))return invalid('All records must match the subject and scoped permission or workflow.')
 const rows=events.filter(e=>e.time>=pack.cutoff&&e.time<=pack.until).sort((a,b)=>a.time.localeCompare(b.time))
 const of=t=>rows.filter(e=>e.type===t)
 const removed=of('remove'),granted=of('grant')
 if(granted.length){
  const restored=granted.some(g=>removed.some(r=>r.time<g.time))
  add('Grant history','Failed',restored?'Access returned after a recorded removal.':'A grant occurred during the restricted window. Restoration is unproven.',[...removed,...granted])
 }else if(!removed.length||pack.historyComplete!==true)add('Grant history','Incomplete','Provide removal and complete grant history for this window.',removed)
 else add('Grant history','Verified','Removal recorded with no subsequent grant in the supplied window.',removed)
 for(const [type,name] of [['effective','Effective access'],['delegation','Delegated authority']]){
  const last=of(type).filter(e=>e.time===pack.until)
  if(last.some(e=>e.active===true))add(name,'Failed','Still active at the end of the window.',last)
  else if(last.length!==1||last[0].active!==false)add(name,'Incomplete','Provide one explicit end-of-window state check.',last)
  else add(name,'Verified','Inactive at the end of the window.',last)
 }
 const runs=of('run')
 if(!runs.length)add('Workflow run','Incomplete','No observed run during the window.')
 if(pack.runsComplete!==true)add('Run coverage','Incomplete','Confirm coverage for all scheduled runs.')
 for(const r of runs){
  const receipts=of('receipt').filter(e=>e.run===r.id&&e.time>=r.time)
  if(!text(r.actor))add('Runtime identity','Incomplete','Missing execution identity.',[r])
  else if(r.actor!==pack.authorizedActor)add('Runtime identity','Failed','Run used an unapproved identity.',[r])
  else add('Runtime identity','Verified','Executed by '+r.actor+'.',[r])
  if(r.success===false)add('Workflow run','Failed','The workflow reported a failure.',[r])
  else if(r.success!==true)add('Workflow run','Incomplete','Missing completion status.',[r])
  else add('Workflow run','Verified','Run completed.',[r])
  if(receipts.some(e=>text(e.output)&&e.output!==pack.expectedOutput))add('Delivery','Failed','Destination recorded an unexpected output.',receipts)
  else if(receipts.length!==1||receipts[0].output!==pack.expectedOutput||receipts[0].source===r.source)add('Delivery','Incomplete','Need a separate destination receipt for this run.',[r,...receipts])
  else add('Delivery','Verified','Destination confirmed '+pack.expectedOutput+'.',receipts)
 }
 return finish()
}

export function sample(subject='EMP-0001',variant='baseline',workflow='Ledger reconciliation'){
 const permission='Ledger Approver',authorizedActor='SVC-1502',expectedOutput='batch-042',at=time=>'2026-12-18T'+time+':00Z'
 const cutoff=at('09:00'),until=at('10:00')
 const events=[]
 const add=(id,time,type,source,attrs)=>events.push({id,time:at(time),type,source,subject,...(['grant','remove','effective'].includes(type)?{permission}:{workflow}),...attrs})
 add('G1','09:01','remove','Directory')
 if(variant==='baseline')add('G2','09:08','grant','Roster sync')
 add('S1','10:00','effective','Application',{active:variant==='baseline'})
 add('D1','10:00','delegation','Agent registry',{active:false})
 add('R1','09:20','run','Scheduler',{actor:variant==='baseline'?subject:authorizedActor,success:true})
 if(variant!=='missing')add('O1','09:22','receipt','Destination',{run:'R1',output:expectedOutput})
 return {version:1,subject,permission,workflow,authorizedActor,expectedOutput,cutoff,until,historyComplete:true,runsComplete:true,events}
}
