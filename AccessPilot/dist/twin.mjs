import {reviewPriority,traceRisk} from './risk.mjs?v=10'
// Identity digital twin. Each run starts from a copy of the same directory observation.
function twinPolicies(m){
 return new Map(m.roles?Object.entries(m.roles):m.people.map(p=>[p.title,p.expected]))
}
function twinReady(p){return ['Employed','Transferred'].includes(p.state)&&p.status!=='Unknown'}
function twinPlan(m,kind){
 if(kind==='empty')return []
 const supervisors=m.people.filter(p=>twinReady(p)&&p.expected.includes('wire-approve'))
 const maker=m.people.find(p=>twinReady(p)&&p.expected.includes('wire-create')&&!p.actual.includes('wire-approve'))
 if(!supervisors.length)return []
 const exits=supervisors.map(p=>({id:p.id,role:null}))
 if(kind==='exit'||!maker)return exits
 const handoff={id:maker.id,role:supervisors[0].role||supervisors[0].title}
 return kind==='early'?[handoff,...exits]:[...exits,handoff]
}
function twinMeasure(m,staff){
 const active=staff.filter(twinReady)
 const processes=m.pairs.map(([a,b])=>{
  const has=(p,k)=>p.actual.includes(k)
  const left=active.filter(p=>has(p,a)),right=active.filter(p=>has(p,b))
  const makers=left.filter(p=>p.expected.includes(a)&&!has(p,b)).map(p=>p.id)
  const checkers=right.filter(p=>p.expected.includes(b)&&!has(p,a)).map(p=>p.id)
  const conflicts=left.filter(p=>has(p,b)).map(p=>p.id)
  return {a,b,makers,checkers,conflicts,raw:left.length*right.length-conflicts.length,eligible:makers.length*checkers.length}
 })
 return {processes,conflicted:new Set(processes.flatMap(x=>x.conflicts)).size,
  excess:staff.reduce((n,p)=>n+p.actual.filter(k=>!p.expected.includes(k)).length,0),
  retained:staff.filter(p=>p.state==='Exited'&&p.actual.length).map(p=>p.id)}
}
function runTwin(m,changes){
 const roles=twinPolicies(m),ids=new Set(),initial=m.people.map(p=>({...p,expected:p.state==='Exited'?[]:p.expected}))
 if(!Array.isArray(changes)||changes.length>initial.length||new Set(initial.map(p=>p.id)).size!==initial.length)throw Error('Invalid scenario')
 const before=twinMeasure(m,initial)
 const steps=changes.map(({id,role})=>{
  const p=initial.find(p=>p.id===id)
  if(!p||!twinReady(p)||ids.has(id)||(role!==null&&(!roles.has(role)||role===(p.role||p.title))))throw Error('Choose a different role and one change per eligible employee.')
  ids.add(id)
  return {id,name:p.name,from:p.role||p.title,role}
 })
 function replay(retain){
  let staff=initial
  return steps.map(step=>{
   const expected=step.role===null?[]:roles.get(step.role)
   staff=staff.map(p=>p.id===step.id?{...p,state:step.role===null?'Exited':'Transferred',
     expected,actual:retain?[...new Set([...p.actual,...expected])]:[...expected]}:p)
   return twinMeasure(m,staff)
  })
 }
 const cleaned=replay(false),overlap=replay(true)
 const warnings=[]
 if(!m.fresh||(m.validUntil!=null&&(!Number.isFinite(m.validUntil)||Date.now()>=m.validUntil)))warnings.push('Snapshot stale or incomplete. Refresh before review.')
 if(initial.some(p=>p.status==='Unknown'))warnings.push('Missing identities are excluded. Coverage is uncertain.')
 if(initial.some(p=>!['Unknown','Disabled'].includes(p.status)))warnings.push('Unexpected active lab login. Check the directory.')
 const gaps=cleaned.flatMap((frame,i)=>frame.processes.flatMap((x,j)=>
  !x.eligible&&(i?cleaned[i-1]:before).processes[j].eligible?[{step:i+1,process:x.a,until:cleaned.findIndex((f,k)=>k>i&&f.processes[j].eligible)+1||null}]:[]))
 return {version:'1.1',scope:'Read-only staffing simulation. Only changed identities receive their modeled role. No credentials or permissions are changed.',
  source:m.source,snapshot:m.snapshot,warnings,steps,before,cleaned,overlap,gaps}
}
function twinView(root,m){
 const esc=x=>String(x).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
 const names=ids=>ids.map(id=>m.people.find(p=>p.id===id)?.name||id).join(', ')||'None'
 const roles=twinPolicies(m)
 let changes=twinPlan(m,'late')
 const q=s=>root.querySelector(s)
 const opt=(v,label)=>'<option value="'+esc(v)+'">'+esc(label)+'</option>'
 const controls='<button data-scenario="exit">Two departures</button><button data-scenario="late">Replace last</button><button data-scenario="early">Replace first</button><button data-scenario="empty">Clear</button>'
 root.innerHTML=`<div class="tw"><div class="tw-head"><div><small>ZEGS BANK · READ ONLY</small><h1>Identity digital twin</h1></div><button id="tw-export">Export scenario</button></div>
 <p>${esc(m.source)} · ${m.people.length} identities · ${m.pairs.length} duty pairs</p>
 <div class="tw-card"><h2>Can the wire desk stay open?</h2>
 <p>Try moving a specialist into supervision before or after the supervisors leave. Each step takes effect before the next.</p>
 <div class="tw-actions">${controls}</div>
 <div id="tw-steps"></div>
 <div class="tw-fields"><label>Employee<select id="tw-id"></select></label><label>Change<select id="tw-role"></select></label><button id="tw-add">Add step</button></div>
 </div><div id="tw-result" aria-live="polite"></div>
 <p>Staffing model only. Each eligible pair needs two different employees, each assigned the relevant duty within their role and neither holding both duties. Disabled lab logins count for staffing. This model cannot verify transaction authority, shift availability or training.</p></div>`
 function options(){
   const p=m.people.find(x=>x.id===q('#tw-id').value)
   q('#tw-role').innerHTML=opt('','Leave the bank')+[...roles.keys()].filter(k=>k!==(p?.role||p?.title)).sort().map(k=>opt(k,'Move to '+k)).join('')
   q('#tw-add').disabled=!p
 }
 function refresh(){
  const data=runTwin(m,changes)
  const {steps,before,gaps,cleaned,overlap,warnings}=data
  const final=cleaned.at(-1)||before, retained=overlap.at(-1)||before
  q('#tw-id').innerHTML=m.people.filter(p=>twinReady(p)&&!changes.some(c=>c.id===p.id)).map(p=>opt(p.id,p.name+' · '+(p.role||p.title))).join('')
  options()
  root.querySelectorAll('[data-scenario]').forEach(b=>b.setAttribute('aria-pressed',String(JSON.stringify(changes)===JSON.stringify(twinPlan(m,b.dataset.scenario)))))
  const label=i=>esc(steps[i].name)+' · '+esc(steps[i].role||'Exit')
  q('#tw-steps').innerHTML=steps.map((s,i)=>'<div class="tw-step"><b>'+ (i+1)+'</b><span>'+label(i)+'</span><button aria-label="Move step '+(i+1)+' up" data-up="'+i+'" '+(!i?'disabled':'')+'>↑</button><button aria-label="Remove step '+(i+1)+'" data-remove="'+i+'">Remove</button></div>').join('')
  root.querySelectorAll('[data-remove]').forEach(b=>b.onclick=()=>{changes.splice(+b.dataset.remove,1);refresh()})
  root.querySelectorAll('[data-up]').forEach(b=>b.onclick=()=>{const i=+b.dataset.up;if(i){changes.splice(i-1,0,changes.splice(i,1)[0]);refresh()}})
  const row=(title,key)=>'<tr><th>'+title+'</th><td>'+before[key]+'</td><td>'+retained[key]+'</td><td>'+final[key]+'</td></tr>'
  const results=before.processes.map((start,j)=>{
   const x=final.processes[j], sequence=[start,...cleaned.map(f=>f.processes[j])]
   const changed=sequence.some(v=>v.eligible!==start.eligible||v.raw!==start.raw||v.makers.join()!==start.makers.join()||v.checkers.join()!==start.checkers.join())
   const state=!x.eligible?(start.eligible?'Stopped':'No coverage'):gaps.some(g=>g.process===x.a)?'Recovered':x.checkers.length===1||x.makers.length===1?'Single dependency':'Covered'
   return '<details '+(changed?'open':'')+'><summary>'+esc(x.a+' / '+x.b)+' · '+state+'</summary><div class="tw-line">'+sequence.map((v,i)=>'<div class="'+(!v.eligible?'tw-stop':'')+'"><small>'+(i?'Step '+i:'Today')+'</small><strong>'+v.eligible+'</strong><small>'+v.raw+' raw pairs</small></div>').join('')+'</div><p><b>Final creators or initiators</b> · '+esc(names(x.makers))+'<br><b>Final reviewers or approvers</b> · '+esc(names(x.checkers))+'<br><b>Eligible teams if old access stays</b> · '+retained.processes[j].eligible+'<br><b>Excluded for conflicting duties</b> · '+esc(names(x.conflicts))+'</p></details>'
  })
  q('#tw-result').innerHTML=`<div class="tw-alert ${gaps.length||warnings.length?'tw-stop':''}"><h2>${warnings.length?'Evidence needs review':gaps.length?'Coverage interruption detected':'No new interruption modeled'}</h2>
   ${warnings.map(w=>'<p>'+esc(w)+'</p>').join('')}
   ${gaps.map(g=>'<p>Step '+g.step+' · '+esc(g.process)+' loses all eligible pairs. '+(g.until?'Coverage returns at step '+g.until+'.':'Coverage stays at zero.')+'</p>').join('')}
   ${gaps.length?'<p>Move a qualified replacement ahead of the departure and compare again.</p>':''}</div>
  <div class="tw-card"><h2>Eligible two-person teams by step</h2><p>Raw pairs use direct assignments alone. The large numbers also enforce role and separation rules.</p>${results.join('')}</div>
  <div class="tw-card"><h2>What if old permissions linger?</h2><p>Compare keeping old access with replacing it at each step. Unchanged staff keep their current assignments.</p>
  <table><thead><tr><th>Bank totals</th><th>Today</th><th>Keep old</th><th>Replace</th></tr></thead><tbody>
   ${row('People with conflicts','conflicted')}${row('Excess permissions','excess')}
   <tr><th>Departed with access</th><td>${before.retained.length}</td><td>${retained.retained.length}</td><td>${final.retained.length}</td></tr></tbody></table></div>`
 }
 q('#tw-id').onchange=options
 q('#tw-add').onclick=()=>{changes.push({id:q('#tw-id').value,role:q('#tw-role').value||null});refresh()}
 root.querySelectorAll('[data-scenario]').forEach(b=>b.onclick=()=>{changes=twinPlan(m,b.dataset.scenario);refresh()})
 q('#tw-export').onclick=()=>{
  const a=document.createElement('a'),url=URL.createObjectURL(new Blob([JSON.stringify(runTwin(m,changes),null,2)],{type:'application/json'}))
  a.href=url;a.download='AccessPilot-scenario.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)
 }
 refresh()
}

// A process fails if either side loses every eligible member.
// The two sets are disjoint by construction in twinMeasure.
function outageModel(m,people){
 const n=people.filter(twinReady).length
 const scenarios=n+n*(n-1)/2
 const rows=twinMeasure(m,people).processes.map(x=>{
  const a=x.makers.length,b=x.checkers.length
  const single=a&&b?Number(a===1)+Number(b===1):n
  const doubles=a&&b?single*(n-1)+Number(a===2)+Number(b===2)-Number(single===2):n*(n-1)/2
  return {process:x.a+' / '+x.b,eligible:x.eligible,minimum:Math.min(a,b),
    dependencies:[x.makers,x.checkers].filter(z=>z.length===1).flat(),single,doubles}
 })
 return {n,scenarios,rows,failures:rows.reduce((sum,r)=>sum+r.single+r.doubles,0)}
}
function resiliencePlan(m,selection){
 const {warnings}=runTwin(m,[])
 if(!m.frames?.length)throw Error('Missing directory frames')
 const latest=new Map(m.frames.at(-1).rows.map(r=>[r[0],r]))
 if(m.people.some(p=>{
  const row=latest.get(p.id)
  if(!row||row[2]!==p.status)return true
  const keys=row[1].split(', ').filter(k=>k.startsWith('ZB-App-')).map(k=>k.slice(7))
  return keys.length!==p.actual.length||keys.some(k=>!p.actual.includes(k))
 }))warnings.push('Latest evidence differs from the roster. Refresh the import.')
 const before=outageModel(m,m.people)
 const preview=ids=>outageModel(m,m.people.map(p=>ids.has(p.id)?{...p,actual:p.actual.filter(k=>p.expected.includes(k))}:p))
 const candidates=[]
 for(const p of m.people){
  const cut=p.actual.filter(k=>!p.expected.includes(k))
  if(!cut.length||p.status==='Unknown')continue
  const start=reviewPriority(m,p),end=reviewPriority(m,p,cut)
  const blocks=[]
  if(start.score===null)blocks.push('Check missing history')
  if(cut.some(k=>!Object.hasOwn(m.apps,k)))blocks.push('Identify unmapped permissions')
  if(p.unmanaged?.length||p.absent?.length)blocks.push('Verify group mappings')
  const after=preview(new Set([p.id]))
  if(after.rows.some((x,i)=>x.eligible<before.rows[i].eligible))blocks.push('Review lost coverage')
  const events=traceRisk(m.frames,p.id)
  const recent=events.slice(events.map(e=>e.kind).lastIndexOf('Gap')+1)
  const evidence=recent.filter(e=>cut.includes(e.key)&&['Added','Returned'].includes(e.kind))
  candidates.push({id:p.id,name:p.name,cut,blocks,start,end,evidence,
   prevented:before.failures-after.failures,points:start.score===null?0:start.score-end.score})
 }
 candidates.sort((a,b)=>a.blocks.length-b.blocks.length||b.prevented-a.prevented||b.points-a.points||a.id.localeCompare(b.id))
 const eligible=candidates.filter(c=>!c.blocks.length)
 const ids=selection??(warnings.length?[]:eligible.slice(0,1).map(c=>c.id))
 if(!Array.isArray(ids)||new Set(ids).size!==ids.length||ids.some(id=>!eligible.some(c=>c.id===id)))throw Error('Invalid review set')
 const selected=warnings.length?[]:ids
 const chosen=candidates.filter(c=>selected.includes(c.id))
 const after=preview(new Set(selected))
 return {version:'1.2',source:m.source,snapshot:m.snapshot,warnings,selected,candidates,before,after,
  prevented:before.failures-after.failures,points:chosen.reduce((s,c)=>s+c.points,0),
  scope:'Read-only. Each failed process in each one or two person absence counts once. Review points are policy weights. No probabilities or financial losses inferred.'}
}
function resilienceView(root,m){
 const safe=x=>String(x).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
 const name=id=>safe(m.people.find(p=>p.id===id)?.name||id)
 const q=s=>root.querySelector(s)
 root.innerHTML=`<section class="tw"><div class="tw-head"><div><small>ZEGS BANK · READ ONLY</small><h1>Resilience planner</h1></div><button id="rp-save">Export review</button></div>
 <p>${safe(m.source)} · What if one or two employees are unavailable tomorrow?</p>
 <div id="rp-body" aria-live="polite"></div>
 <details><summary>How these numbers work</summary>
 <p>Every possible absence of one or two current employees counts once per process. A process fails when either side has no eligible employee left. Each employee needs the duty in their role and assignments, without the opposing duty. Disabled lab accounts represent staff. Unknown records are excluded.</p>
 <p>The planner ranks proposals by failures avoided individually, then by review points removed. The combined plan is recalculated from scratch. Points use the Identity risk rules. Past events remain in the score. These are simulated staffing outcomes, not probabilities, transaction limits or dollar losses.</p></details></section>`
 function draw(ids,focus){
  const r=resiliencePlan(m,ids),{before,after,candidates,selected,warnings}=r
  const stat=(n,t)=>'<div><small>'+t+'</small><strong>'+n+'</strong></div>'
  const rows=after.rows.map((x,i)=>{
   const old=before.rows[i],label=x.eligible?x.minimum+' absence'+(x.minimum===1?'':'s')+' to stop':'Already uncovered'
   return '<details '+(x.minimum<2||x.eligible!==old.eligible?'open':'')+'><summary>'+safe(x.process)+' · '+label+'</summary><p>Eligible pairs '+old.eligible+' → '+x.eligible+' · Failed single absences '+old.single+' → '+x.single+' · Failed double absences '+old.doubles+' → '+x.doubles+'</p><p>'+(x.dependencies.length?'Single points of failure · '+x.dependencies.map(name).join(', '):x.eligible?'Each side has a backup.':'Confirm both duties have assigned staff.')+'</p></details>'
  }).join('')
  const cards=candidates.map((c,i)=>{
   const on=selected.includes(c.id)
   return '<div class="tw-card"><div class="tw-head"><h2>'+safe(c.name)+'</h2><button data-plan="'+i+'" aria-pressed="'+on+'" '+(warnings.length||c.blocks.length?'disabled':'')+'>'+(on?'Remove from preview':'Add to preview')+'</button></div>'+
   '<p>Review removal of <b>'+safe(c.cut.join(', '))+'</b> with the application owner.</p><small>'+c.prevented+' failures avoided alone · Review points '+(c.start.score===null?'unknown':c.start.score+' → '+c.end.score)+'</small>'+
   '<p>'+c.start.signals.map(x=>safe(x.reason)).join(' · ')+'</p>'+
   c.evidence.map(e=>'<p><b>'+safe(e.kind)+'</b> · '+safe(e.key)+' · '+safe(e.stamp)+' · Check the approval and directory change log.</p>').join('')+
   (c.blocks.length?'<b>Hold · '+safe(c.blocks.join(' · '))+'</b>':'')+
   '<details><summary>Score breakdown and remaining concerns</summary>'+c.start.signals.map(x=>'<p>'+safe(x.points??'?')+' · '+safe(x.control)+'</p>').join('')+'<b>After review if removed</b> · '+(c.end.signals.map(x=>safe(x.reason)).join(', ')||'No scored signals remain')+'</details></div>'
  }).join('')
  q('#rp-body').innerHTML=`<div class="tw-alert ${warnings.length?'tw-stop':''}"><h2>${warnings.length?'Preview paused':r.prevented+' fewer process failures across '+before.scenarios+' absence scenarios'}</h2>
  <p>${warnings.length?safe(warnings.join(' ')):selected.length+' selected · '+(selected.map(name).join(', ')||'Current assignments')+' · No directory changes'}</p></div>
  <div class="tw-line">${stat(before.failures,'Failures today')}${stat(after.failures,'With preview')}${stat(r.points,'Review points removed')}</div>
  <div class="tw-card"><h2>Which operations still depend on one person?</h2><p>Each scenario checks ${before.rows.length} processes. A scenario can interrupt several.</p>${rows}</div>
  <div class="tw-head"><h2>Ranked access reviews</h2><div class="tw-actions"><button id="rp-all" ${warnings.length?'disabled':''}>Preview all eligible</button><button id="rp-clear">Clear preview</button></div></div>
  <p>Only permissions outside the assigned role are considered. Check approved exceptions before acting.</p>${cards||'No observed excess permissions.'}`
  q('#rp-all').onclick=()=>draw(candidates.filter(c=>!c.blocks.length).map(c=>c.id),'#rp-all')
  q('#rp-clear').onclick=()=>draw([],'#rp-clear')
  root.querySelectorAll('[data-plan]').forEach(b=>b.onclick=()=>{
   const id=candidates[+b.dataset.plan].id
   draw(selected.includes(id)?selected.filter(x=>x!==id):[...selected,id],'[data-plan="'+b.dataset.plan+'"]')
  })
  if(focus)q(focus)?.focus({preventScroll:true})
  q('#rp-save').onclick=()=>{
   const report=resiliencePlan(m,selected)
   if(report.warnings.length)draw([])
   const a=document.createElement('a'),url=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}))
   a.download='AccessPilot-resilience.json';a.href=url;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)
  }
 }
 draw()
}

export {runTwin,twinPlan,twinView,resiliencePlan,resilienceView,outageModel}
