const text=x=>typeof x==='string'&&x.trim()===x&&x.length>0&&x.length<=160
const scope=['provider','identityId','entitlementId']
const context=['ticket','subject','permission']
const validTime=x=>text(x)&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString()===x.replace('Z','.000Z')
const fields=(x,names)=>x&&names.every(k=>text(x[k]))&&Object.keys(x).every(k=>names.includes(k))
function requireValid(ok){if(!ok)throw Error('Check IGA scope, fields, unique IDs and timestamps')}
export function attach(d,snapshot){
 const next=structuredClone(d)
 requireValid(next.iga&&snapshot)
 next.igaHistory=[...(next.igaHistory||[]),snapshot]
 governance(next)
 return next
}
export function governance(d){
 if(d.iga===undefined&&d.igaHistory===undefined)return null
 const config=d.iga,history=d.igaHistory??[]
 requireValid(fields(config,scope)&&Array.isArray(history)&&history.length<=1000)
 const ids=new Set()
 let last
 for(const s of history){
  requireValid(fields(s,[...scope,...context,'id','time','membership','decision','provisioning'])&&scope.every(k=>s[k]===config[k])&&context.every(k=>s[k]===d[k])&&validTime(s.time)&&!ids.has(s.id)&&(!last||s.time>last.time))
  requireValid(['direct','indirect','present','absent','unknown'].includes(s.membership)&&['approved-removal','denied-removal','pending','unknown'].includes(s.decision)&&['removed','failed','pending','unknown'].includes(s.provisioning))
  ids.add(s.id);last=s
 }
 const result=(status,detail)=>({status,detail,config,history,latest:last})
 if(!last)return result('Incomplete','The mapped IGA source has no observation yet.')
 const age=Date.parse(last.time)-Date.parse(d.until)
 if(last.time<d.cutoff||age<0||age>300000)return result('Incomplete','Collect a governance snapshot at window close or within five minutes afterward.')
 if(last.decision==='denied-removal'||last.provisioning==='failed')return result('Failed','The removal decision or provisioning result conflicts with this transfer.')
 if(['direct','indirect','present'].includes(last.membership))return result('Failed','The IGA still reports a role membership. Review the assignment path before closing.')
 if(last.membership!=='absent'||last.decision==='pending'||last.provisioning==='pending')return result('Incomplete','Confirm membership coverage and any pending governance work.')
 return result('Verified','The mapped role is absent from the supplied membership list. Approval and provisioning are reported separately.')
}
export function demoIGA(base,mode){
 const d=structuredClone(base)
 d.ticket='IGA-1042'
 d.iga={provider:'midPoint',identityId:'00000000-0000-4000-8000-000000000111',entitlementId:'00000000-0000-4000-8000-000000000222'}
 return attach(d,{...d.iga,ticket:d.ticket,subject:d.subject,permission:d.permission,id:'MP-1042',time:d.until,membership:mode==='conflict'?'indirect':'absent',decision:'unknown',provisioning:'unknown'})
}
