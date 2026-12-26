import {attach} from '../dist/iga.mjs'
import {readFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {analyze,compare,example} from '../dist/impact.mjs'
export function join(plan,{entra,jira,ad,iga}={}){
 const d=structuredClone(plan)
 if(jira){
  const tickets=jira.issues.filter(i=>i.key===d.ticket)
  if(tickets.length!==1||!tickets[0].fields.status.name)throw Error('Expected one matching ticket')
  d.ticketStatus=tickets[0].fields.status.name
 }
 if(ad){
  if(!d.account||!d.group||!Array.isArray(ad))throw Error('Supply account and group mappings')
  if(d.adAt!==d.until||ad.some(x=>!x.Account||x.Group!==d.group||x.Status!=='Direct member'))throw Error('AD export must match the planned group and observation time')
  if(ad.some(x=>x.Account.toLowerCase()===d.account.toLowerCase()&&x.Group===d.group&&x.Status==='Direct member'))
   d.records.push({type:'effective',id:'AD-snapshot',source:'AD direct membership',subject:d.subject,permission:d.permission,time:d.adAt,active:true})
 }
 if(entra){
  if(!d.userId||!d.groupId)throw Error('Supply userId and groupId mappings')
  if(entra['@odata.nextLink'])d.historyComplete=false
  for(const a of entra.value){
   if(a.result!=='success'||!['Add member to group','Remove member from group'].includes(a.activityDisplayName))continue
   const targets=a.targetResources
   const user=targets.find(t=>t.type==='User'&&t.id===d.userId)
   if(!user){if(!targets.some(t=>t.type==='User'))d.historyComplete=false;continue}
   const groups=targets.filter(t=>t.type==='Group').map(t=>t.id)
   for(const p of user.modifiedProperties||[])if(p.displayName==='Group.ObjectID')for(const v of [p.newValue,p.oldValue])if(v)groups.push(String(v).replace(/^"|"$/g,''))
   if(!groups.length){d.historyComplete=false;continue}
   if(!groups.includes(d.groupId))continue
   if(!a.id||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z$/.test(a.activityDateTime))throw Error('Invalid audit event')
   const time=a.activityDateTime.replace(/\.\d+Z$/,'Z')
   if(time===d.until&&/\.[0-9]*[1-9]/.test(a.activityDateTime))continue
   d.records.push({type:a.activityDisplayName.startsWith('Add')?'grant':'remove',time,subject:d.subject,permission:d.permission,id:'Graph-'+a.id,source:'Entra',})
  }
 }
 return iga===undefined?d:attach(d,iga)
}
export async function draft(report,send=fetch){
 if(!process.env.OPENAI_API_KEY)throw Error('Missing model key')
 const findings=report.results.map((j,i)=>({index:i+1,depth:j.path.length,status:j.status,checks:j.checks.map(c=>[c.label,c.status])}))
 const res=await send('https://api.openai.com/v1/responses',{method:'POST',signal:AbortSignal.timeout(30000),headers:{Authorization:'Bearer '+process.env.OPENAI_API_KEY,'Content-Type':'application/json'},body:JSON.stringify({model:process.env.AP_MODEL||'gpt-4.1-mini',store:false,max_output_tokens:450,instructions:'Draft a short IAM investigation note using only the supplied control results. Cite workflow indexes. Distinguish observations from possible impact. Suggest read-only checks. Never authorize changes.',input:JSON.stringify({status:report.status,governance:report.governance?.status,gaps:report.gaps.length,findings})})})
 if(!res.ok)throw Error('Draft unavailable')
 const note=(await res.json()).output.flatMap(o=>o.content||[]).filter(c=>c.type==='output_text').map(c=>c.text).join(' ')
 if(!note)throw Error('Empty draft')
 return note
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const [command,file,...paths]=process.argv.slice(2)
 const read=p=>p&&p!=='-'?JSON.parse(readFileSync(p,'utf8').replace(/^\uFEFF/,'')):undefined
 const print=x=>console.log(JSON.stringify(x))
 if(command==='sample')print(example(file))
 else if(command==='combine'){const bundle=join(...JSON.parse(readFileSync(0,'utf8')));analyze(bundle);print(bundle)}
 else if(command==='join'){
  const [entra,jira,ad,iga]=paths.map(read),bundle=join(read(file),{entra,jira,ad,iga})
  analyze(bundle);print(bundle)
 }else if(command==='draft')print({draft:await draft(analyze(read(file)))})
 else if(command==='check')print(analyze(read(file)))
 else if(command==='watch'){
  let last,previous,failed=false
  function tick(){
   try{
    const r=analyze(read(file)),change=compare(previous,r),key=JSON.stringify(r)
    if(key!==last||failed)print({observed:new Date().toISOString(),change,status:r.status,governance:r.governance?.status,ticket:r.ticket,until:r.until,gaps:r.gaps,checks:r.results.map(x=>[x.workflow,x.status])})
    last=key;previous=r;failed=false
   }catch{if(!failed)console.error('Evidence unavailable or invalid. Last observation retained.');failed=true}
  }
  tick();setInterval(tick,5000)
 }else throw Error('Use sample, join, check, draft or watch')
}
