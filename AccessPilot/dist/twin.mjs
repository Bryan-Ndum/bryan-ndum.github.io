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

export {runTwin,twinPlan,twinView}
